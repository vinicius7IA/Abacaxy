/* linha.js — painel "Agora": o que o Presidente precisa ver ao abrir o app.
   1) Para aprovar: thumb + vídeo + aprovar / pedir ajuste com 1 toque.
   2) Próximo a sair: agendados (com hora) e aprovados esperando agendar.
   3) Linha de produção: cada etapa com os vídeos que estão nela e as últimas entregas REAIS
      (registradas pelo Muse com abacaxy_registrar_etapa). Sem registro = não aparece entrega. */
(function () {
  'use strict';
  var A = window.Abacaxi;
  /* etapas reais de um vídeo até sair no YouTube (mesma numeração do quadro de Produção) */
  var IC = {
    pauta: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9V16h7v-2.1A6 6 0 0 0 12 3z"/>',
    roteiro: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
    capa: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
    thumbnail: '<rect x="2" y="5" width="20" height="14" rx="2.5"/><path d="M10 9.5v5l4.5-2.5z"/>',
    descricao: '<path d="M4 6h16M4 10h16M4 14h10M4 18h6"/>',
    afiliado: '<path d="M3 12V4h8l9 9-8 8z"/><circle cx="7.5" cy="8.5" r="1.2"/>',
    audio: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    montagem: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/>',
    revisao: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    aprovado: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9.5"/>',
    agendado: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M12 13v3l2 1"/>',
    publicado: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>'
  };
  /* n = etapa antiga (1–11, a que agentes/MCP usam); k = fase (coluna do quadro). Descrição e Link de afiliado são etapa 5. */
  var ETAPAS = [
    { n: 1, k: 'pauta', nome: 'Pauta', f: 'p' }, { n: 2, k: 'roteiro', nome: 'Roteiro', f: 'p' },
    { n: 3, k: 'capa', nome: 'Capa', f: 'p' }, { n: 4, k: 'thumbnail', nome: 'Thumbnail', f: 'p' },
    { n: 5, k: 'descricao', nome: 'Descrição', f: 'p' }, { n: 5, k: 'afiliado', nome: 'Link de afiliado', f: 'p' },
    { n: 6, k: 'audio', nome: 'Áudio', f: 'p' }, { n: 7, k: 'montagem', nome: 'Montagem', f: 'p' },
    { n: 8, k: 'revisao', nome: 'Revisão', f: 'r' }, { n: 9, k: 'aprovado', nome: 'Aprovado', f: 's' },
    { n: 10, k: 'agendado', nome: 'Agendado', f: 's' }, { n: 11, k: 'no_ar', nome: 'No ar', f: 's' }
  ];
  var FASE_PADRAO = ['', 'pauta', 'roteiro', 'capa', 'thumbnail', 'descricao', 'audio', 'montagem', 'revisao', 'aprovado', 'agendado', 'no_ar'];
  function faseDe(ep) { return ep.fase && ETAPAS.some(function (e) { return e.k === ep.fase && e.n === ep.etapa; }) ? ep.fase : FASE_PADRAO[ep.etapa]; }
  function icone(k) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (IC[k] || '') + '</svg>'; }
  var NOME_ETAPA = {}; ETAPAS.forEach(function (e) { NOME_ETAPA[e.k] = e.nome; });
  function esc(v) { return A.utils.escapeHtml(v); }
  function eps() { return (A.data.episodios && A.data.episodios.episodios) || []; }
  function canal(id) { var l = (A.data.canais && A.data.canais.canais) || []; for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return { id: id, nome: id }; }
  function ytId(u) { var m = String(u || '').match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([A-Za-z0-9_-]{6,20})/); return m ? m[1] : null; }
  function thumbDe(ep) { if (ep.thumb_url) return ep.thumb_url; var id = ytId(ep.video_revisao_url || ep.url_publica); return id ? 'https://i.ytimg.com/vi/' + id + '/mqdefault.jpg' : ''; }
  function ha(iso) {
    if (!iso) return '';
    var min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    return min < 1 ? 'agora' : min < 60 ? 'há ' + min + ' min' : min < 1440 ? 'há ' + Math.round(min / 60) + ' h' : 'há ' + Math.round(min / 1440) + ' d';
  }
  function quando(iso) {
    var d = new Date(iso); if (isNaN(d)) return esc(iso);
    var hoje = new Date(), am = new Date(); am.setDate(hoje.getDate() + 1);
    var dia = d.toDateString() === hoje.toDateString() ? 'hoje' : d.toDateString() === am.toDateString() ? 'amanhã' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    return dia + (/T\d/.test(iso) ? ' às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '');
  }
  function nomeAg(id) { var l = (A.data.agentes && A.data.agentes.agentes) || []; for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i].nome_pessoa || l[i].nome || id; return id; }

  function cardVideo(ep, modo) {
    var t = thumbDe(ep), c = canal(ep.canal_id);
    return '<button type="button" class="ag-vid" data-ag-video="' + esc(ep.id) + '">' +
      '<span class="ag-th">' + (t ? '<img src="' + esc(t) + '" alt="" loading="lazy">' : '<i>sem thumb</i>') + (modo === 'rev' && ep.video_revisao_url ? '<b class="ag-play">▶</b>' : '') + '</span>' +
      '<span class="ag-vt"><small>' + esc(c.nome || ep.canal_id) + (ep.numero != null ? ' · ep ' + ep.numero : '') + '</small><strong>' + esc(ep.titulo) + '</strong>' +
      (modo === 'rev' ? '<em class="ok">Assistir e aprovar</em>' : modo === 'ag' ? '<em>' + (ep.agendado_para ? 'Sai ' + quando(ep.agendado_para) : 'Agendado (sem hora registrada)') + '</em>' : '<em>' + (ep.video_revisao_url ? 'Aprovado · falta agendar' : 'Aprovado sem link de revisão') + '</em>') +
      '</span></button>';
  }

  /* Esteira: capas reais dos vídeos em produção passando da esquerda para a direita. */
  function esteira(lista) {
    var vivos = lista.filter(function (e) { return e.etapa >= 1 && e.etapa <= 8 && thumbDe(e); })
      .sort(function (a, b) { return String(b.atualizado_em || '').localeCompare(String(a.atualizado_em || '')); }).slice(0, 8);
    if (!vivos.length) return '';
    var dur = Math.max(16, vivos.length * 3.2);
    return '<div class="lp-esteira" aria-hidden="true" data-estilo="--dur:' + dur + 's"><span class="lp-trilho"></span>' + vivos.map(function (e, i) {
      return '<img src="' + esc(thumbDe(e)) + '" alt="" loading="lazy" data-estilo="--atraso:' + (-(dur / vivos.length) * i).toFixed(2) + 's">';
    }).join('') + '</div>';
  }
  function html(filtro) {
    var lista = filtro ? eps().filter(filtro) : eps();
    var rev = lista.filter(function (e) { return e.etapa === 8; });
    var ag = lista.filter(function (e) { return e.etapa === 10; }).sort(function (a, b) { return String(a.agendado_para || '9').localeCompare(String(b.agendado_para || '9')); });
    var apr = lista.filter(function (e) { return e.etapa === 9; });
    var muse = A.museStatus ? A.museStatus() : { estado: 'nunca', texto: '' };

    var entregas = [];
    lista.forEach(function (e) { var p = e.producao || {}; Object.keys(p).forEach(function (k) { entregas.push({ ep: e, k: k, it: p[k] }); }); });
    entregas.sort(function (a, b) { return String(b.it.em).localeCompare(String(a.it.em)); });

    var linha = ETAPAS.map(function (et, i) {
      var aqui = lista.filter(function (e) { return faseDe(e) === et.k; });
      var fazendo = aqui.filter(function (e) { var it = (e.producao || {})[et.k]; return it && it.status === 'fazendo' && (Date.now() - new Date(it.em).getTime()) < 6 * 3600e3; });
      var dica = aqui.length ? aqui.slice(0, 3).map(function (e) { return e.titulo; }).join(' · ') + (aqui.length > 3 ? ' +' + (aqui.length - 3) : '') : 'Nenhum vídeo nesta etapa';
      return '<li class="lp-st f-' + et.f + (aqui.length ? ' tem' : '') + (fazendo.length ? ' viva' : '') + '" title="' + esc(dica) + '">' +
        (A.cenas ? A.cenas.html(et.k, { tam: 'p', vivo: aqui.length > 0, atraso: i }) + '<i class="lp-n">' + (i + 1) + '</i>' : '<span class="lp-ic">' + icone(et.k) + '<i>' + (i + 1) + '</i></span>') + '<b>' + et.nome + '</b>' +
        '<small>' + (fazendo.length ? 'fazendo agora' : aqui.length ? aqui.length + (aqui.length === 1 ? ' vídeo' : ' vídeos') : '—') + '</small></li>';
    }).join('');

    return '<section class="agora" aria-label="Agora">' +
      '<div class="ag-top"><h2>Agora</h2><span class="ag-muse ' + muse.estado + '"><i></i>' + esc(muse.texto || '') + '</span></div>' +
      '<div class="ag-grid">' +
        '<div class="ag-box ag-rev"><h3>Para aprovar <span>' + rev.length + '</span></h3>' +
          (rev.length ? '<div class="ag-vids ag-vids-grade">' + rev.map(function (e) { return cardVideo(e, 'rev'); }).join('') + '</div>' : '<p class="ag-vazio">Nada esperando aprovação.</p>') + '</div>' +
        '<div class="ag-box ag-prox"><h3>Próximo a sair</h3>' +
          (ag.length ? '<div class="ag-vids">' + ag.slice(0, 3).map(function (e) { return cardVideo(e, 'ag'); }).join('') + '</div>'
            : apr.length ? '<p class="ag-nota0">Nenhum com horário marcado. Próximos aprovados na fila:</p><div class="ag-vids">' + apr.slice().sort(function (a, b) { return (a.numero || 999) - (b.numero || 999); }).slice(0, 3).map(function (e) { return cardVideo(e, 'apr'); }).join('') + '</div>'
            : '<p class="ag-vazio">Nenhum vídeo aprovado ou agendado.</p>') +
          (apr.length && ag.length ? '<p class="ag-nota">' + apr.length + ' aprovado' + (apr.length > 1 ? 's' : '') + ' esperando agendar' + (apr.filter(function (e) { return !e.video_revisao_url; }).length ? ' (' + apr.filter(function (e) { return !e.video_revisao_url; }).length + ' sem link de revisão)' : '') + ' · <a href="#/producao">ver</a></p>' : '') + '</div>' +
      '</div>' +
      '<div class="ag-box ag-linha"><h3>Linha de produção <small class="lp-leg"><i class="f-p"></i>Agentes produzem<i class="f-r"></i>Você revisa<i class="f-s"></i>Publicação</small></h3><ol class="lp-steps">' + linha + '</ol>' + esteira(lista) +
        '<div class="ag-entregas"><h4>Últimas entregas</h4>' +
        (entregas.length ? '<ul>' + entregas.slice(0, 6).map(function (x) {
          var link = x.it.url ? ' <a href="' + esc(x.it.url) + '" target="_blank" rel="noopener">abrir</a>' : x.it.texto ? ' <button type="button" class="ag-txt" data-ag-txt="' + esc(x.ep.id) + '|' + esc(x.k) + '">ler</button>' : '';
          return '<li class="lp-ent"><span class="ag-dot ' + (x.it.status === 'pronto' ? 'ok' : 'vivo') + '"></span><b>' + esc(NOME_ETAPA[x.k] || x.k) + (x.it.status === 'pronto' ? ' pronta' : ' começou') + '</b><span class="lp-tt">' + esc(x.ep.titulo) + '</span><small>' + ha(x.it.em) + '</small>' + link + '</li>';
        }).join('') + '</ul>' : '<p class="ag-vazio">O Muse ainda não registrou entregas de etapa no app. Assim que ele usar <code>abacaxy_registrar_etapa</code>, cada roteiro, capa, áudio e montagem aparece aqui na hora.</p>') +
        '</div></div>' +
      '</section>';
  }

  /* ---- janela do vídeo: assistir + aprovar / pedir ajuste */
  function playerHTML(ep) {
    var u = ep.video_revisao_url || ep.url_publica, id = ytId(u), vert = ep.formato === 'short' || ep.formato === 'reel';
    if (id) return '<div class="tb-player' + (vert ? ' vertical' : '') + '"><iframe src="https://www.youtube-nocookie.com/embed/' + esc(id) + '?playsinline=1&rel=0&modestbranding=1" title="Vídeo" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>';
    if (u) return '<p><a class="btn btn-secondary btn-sm" href="' + esc(u) + '" target="_blank" rel="noopener">Abrir vídeo ↗</a></p>';
    return '<div class="tb-player vazio"><b>Sem link do vídeo</b><span>Este vídeo não tem link para assistir registrado no app.</span></div>';
  }
  function entregasHTML(ep) {
    var p = ep.producao || {};
    return '<ul class="ag-ent">' + ETAPAS.map(function (et) {
      var it = p[et.k];
      return '<li class="' + (it ? it.status : '') + '"><span class="ag-ent-n">' + icone(et.k) + et.nome + '</span>' + (it ? '<em>' + (it.status === 'pronto' ? 'pronta' : 'fazendo') + ' · ' + esc(nomeAg(it.por)) + ' · ' + ha(it.em) + '</em>' + (it.url ? ' <a href="' + esc(it.url) + '" target="_blank" rel="noopener">abrir</a>' : '') + (it.texto ? '<details' + (it.texto_parcial ? ' data-ent-full="' + esc(ep.id + '|' + et.k) + '"' : '') + '><summary>ler</summary><pre>' + esc(it.texto) + (it.texto_parcial ? '…\n\n(carregando o texto completo…)' : '') + '</pre></details>' : '') : '<em class="nd">não registrada no app</em>') + '</li>';
    }).join('') + '</ul>';
  }
  function abrirVideo(d, ep, aoMudar) {
    var rev = ep.etapa === 8;
    d.className = 'dlg ag-dlg';
    d.innerHTML = '<div class="dlg-head"><div><span class="kc-canal">' + esc(canal(ep.canal_id).nome || '') + ' · ' + esc(ep.etapa_label || '') + '</span><h3>' + esc(ep.titulo) + '</h3></div><button class="btn btn-ghost btn-icon" data-x type="button" aria-label="Fechar">✕</button></div>' +
      playerHTML(ep) +
      (rev ? '<div class="ag-acoes"><button type="button" class="btn btn-primary" data-ok>✓ Aprovar</button><button type="button" class="btn btn-secondary" data-aj>↩ Pedir ajuste</button></div>' +
        '<div class="ag-aj" hidden><textarea class="input" rows="3" placeholder="O que precisa corrigir? (obrigatório)"></textarea><button type="button" class="btn btn-secondary btn-sm" data-ajok>Enviar ajuste</button></div><p class="ag-msg" hidden></p>' : '') +
      (ep.revisao ? '<p class="caption">' + (ep.revisao.status === 'aprovado' ? '✓ Aprovado' : '↩ Ajuste pedido') + ' por ' + esc(nomeAg(ep.revisao.por)) + (ep.revisao.nota ? ': ' + esc(ep.revisao.nota) : '') + '</p>' : '') +
      '<h4 class="ag-h4">Entregas de cada etapa</h4>' + entregasHTML(ep);
    if (!d.open) d.showModal();
    d.querySelector('[data-x]').onclick = function () { d.close(); };
    d.onclick = function (ev) { if (ev.target === d) d.close(); };
    if (!rev) return;
    var msg = d.querySelector('.ag-msg');
    function enviar(corpo, ok) {
      msg.hidden = false; msg.textContent = 'Enviando…';
      A.api('/api/acao', corpo).then(function (r) { Object.assign(ep, r.video || {}); msg.textContent = ok; d.querySelectorAll('.ag-acoes button,[data-ajok]').forEach(function (b) { b.disabled = true; }); if (aoMudar) aoMudar(); })
        .catch(function (e) { msg.textContent = e.message; });
    }
    d.querySelector('[data-ok]').onclick = function () { enviar({ acao: 'aprovar', video_id: ep.id }, 'Aprovado ✓ — foi para a fila de publicação.'); };
    d.querySelector('[data-aj]').onclick = function () { var b = d.querySelector('.ag-aj'); b.hidden = false; b.querySelector('textarea').focus(); };
    d.querySelector('[data-ajok]').onclick = function () { var t = d.querySelector('.ag-aj textarea'), n = t.value.trim(); if (!n) { t.focus(); return; } enviar({ acao: 'ajuste', video_id: ep.id, nota: n }, 'Ajuste enviado — o cartão voltou para Montagem com a sua nota.'); };
  }

  function ligar(raiz, d, aoMudar) {
    raiz.querySelectorAll('[data-ag-video]').forEach(function (b) {
      b.onclick = function () { var id = b.getAttribute('data-ag-video'), ep = eps().filter(function (e) { return e.id === id; })[0]; if (ep) abrirVideo(d, ep, aoMudar); };
    });
    raiz.querySelectorAll('[data-ag-txt]').forEach(function (b) {
      b.onclick = function () { var p = b.getAttribute('data-ag-txt').split('|'), ep = eps().filter(function (e) { return e.id === p[0]; })[0]; if (ep) abrirVideo(d, ep, aoMudar); };
    });
  }

  /* roteiro longo: o painel recebe só o começo; ao abrir "ler", baixa o texto completo uma vez */
  var TEXTOS = {};
  document.addEventListener('toggle', function (ev) {
    var d = ev.target; if (!d || !d.open || !d.hasAttribute || !d.hasAttribute('data-ent-full')) return;
    var ch = d.getAttribute('data-ent-full'), p = ch.split('|'), pre = d.querySelector('pre');
    var por = function (t) { pre.textContent = t; d.removeAttribute('data-ent-full'); };
    if (TEXTOS[ch]) return por(TEXTOS[ch]);
    A.api('/api/acao', { acao: 'entrega_texto', video_id: p[0], etapa: p[1] }).then(function (r) { TEXTOS[ch] = (r && r.texto) || ''; por(TEXTOS[ch]); })
      .catch(function (e) { pre.textContent = pre.textContent.replace(/\(carregando o texto completo…\)$/, '(não consegui carregar o resto: ' + e.message + ')'); });
  }, true);
  A.linha = { html: html, ligar: ligar, abrirVideo: abrirVideo, entregasHTML: entregasHTML, etapas: ETAPAS, icone: icone, thumbDe: thumbDe };
})();

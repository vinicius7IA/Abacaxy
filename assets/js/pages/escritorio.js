/* escritorio.js — #/escritorio · Escritório virtual dos agentes.
   O LUGAR de cada personagem vem do status REAL registrado (agentes.json / eventos MCP):
   em execução → mesa; pendência/bloqueio → mesa com alerta; aguardando → copa; sem registro → copa (cinza).
   O andar e o balanço são só animação. "Pré-visualizar" mostra todos trabalhando, com aviso explícito de simulação. */
(function () {
  'use strict';
  var A = window.Abacaxi;
  if (!A) return;
  var esc = A.utils.escapeHtml;
  var preview = false;

  var SALAS = [
    { id: 'pesquisa', nome: 'Pesquisa', cor: '#7c3aed', desc: 'Tendências e pautas', agentes: ['tendencias-ia-videos', 'dobra-caca-oportunidades'] },
    { id: 'roteiro', nome: 'Roteirização', cor: '#06b6d4', desc: 'Roteiros e títulos', agentes: [] },
    { id: 'producao', nome: 'Produção', cor: '#f59e0b', desc: 'Áudio, vídeo e arquivos', agentes: ['dobra-coordenador-producao', 'dobra-producao-noturna'] },
    { id: 'publicacao', nome: 'Publicação', cor: '#a3e635', desc: 'Agenda e postagem', agentes: ['dobra-monetizacao-check-diario'] },
    { id: 'inteligencia', nome: 'Inteligência', cor: '#ec4899', desc: 'Métricas e comparativos', agentes: [] },
    { id: 'monetizacao', nome: 'Monetização', cor: '#22c55e', desc: 'Requisitos e receita', agentes: ['dobra-verificacao-identidade-check'] }
  ];

  function estado(ag) {
    var ex = (ag.execucoes || []).slice().sort(function (a, b) { return (a.inicio || '') < (b.inicio || '') ? 1 : -1; })[0];
    if (ex && ex.resultado === 'em_execucao') return { k: 'trabalhando', t: 'Trabalhando', ex: ex };
    if (ex && (ex.resultado === 'bloqueado' || ex.resultado === 'falhou')) return { k: 'pendencia', t: ex.resultado === 'falhou' ? 'Falhou' : 'Bloqueado', ex: ex };
    if (ag.status === 'sem dados' || !ex) return { k: 'sem', t: 'Sem registro', ex: ex };
    return { k: 'espera', t: 'Aguardando', ex: ex };
  }

  /* tons naturais de roupa (nada neon) */
  var CAMISAS = ['#3b4252', '#8b9096', '#2f4156', '#6b705c', '#c8b9a3', '#e6e1d8', '#7a5c4a', '#4a5a52'];
  var CALCAS = ['#2b3340', '#b9a98c', '#3a3f47', '#5a4d41'];
  var PELE = '#d9b08c';
  var uid = 0;

  function lapAberto() {
    return '<g class="open-lap"><rect x="46" y="74" width="40" height="18" rx="2.5" fill="url(#alu)" stroke="#9aa0a8" stroke-width=".8"/>' +
      '<circle cx="66" cy="83" r="2.4" fill="#c9ced4"/><rect x="40" y="92" width="52" height="2.5" rx="1.2" fill="#aab0b8"/>' +
      '<rect x="46" y="74" width="40" height="18" rx="2.5" fill="#7dd3fc" class="screen-glow" opacity="0" style="mix-blend-mode:screen" fill-opacity=".14"/></g>';
  }
  function lapFechado() { return '<g class="closed-lap"><rect x="36" y="89" width="60" height="4" rx="2" fill="url(#alu)" stroke="#9aa0a8" stroke-width=".6"/></g>'; }

  function assento(ag, st, k, i, sala) {
    var camisa = CAMISAS[(i + sala.nome.length) % CAMISAS.length];
    var id = 'h' + (++uid);
    var ocupado = k === 'trabalhando' || k === 'pendencia';
    return '<div class="seat ' + (ocupado ? 'work' : 'empty') + (k === 'pendencia' ? ' pend' : '') + '">' +
      '<svg viewBox="0 0 132 118" role="img" aria-label="' + esc(ag.nome) + ': ' + esc(st.t) + '"><defs><linearGradient id="alu" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e3e6ea"/><stop offset="1" stop-color="#b9bec6"/></linearGradient><clipPath id="' + id + '"><circle cx="66" cy="32" r="19"/></clipPath></defs>' +
      '<rect x="40" y="30" width="52" height="64" rx="16" fill="#1f2630"/>' + /* encosto da cadeira */
      '<g class="person">' +
        '<path d="M34 96 Q34 56 66 54 Q98 56 98 96 Z" fill="' + camisa + '"/>' +
        '<circle cx="66" cy="32" r="21" fill="#fff"/><image href="assets/img/caxy/caxy-cabeca.webp" x="47" y="13" width="38" height="38" clip-path="url(#' + id + ')" preserveAspectRatio="xMidYMid slice"/>' +
        '<circle cx="66" cy="32" r="19.5" fill="none" stroke="rgba(0,0,0,.25)" stroke-width="1"/>' +
        '<path d="M36 82 Q30 92 42 94" stroke="' + camisa + '" stroke-width="10" stroke-linecap="round" fill="none"/><path d="M96 82 Q102 92 90 94" stroke="' + camisa + '" stroke-width="10" stroke-linecap="round" fill="none"/>' +
        '<circle class="hand" cx="45" cy="93" r="4.2" fill="' + PELE + '"/><circle class="hand b" cx="87" cy="93" r="4.2" fill="' + PELE + '"/>' +
      '</g>' + lapAberto() + lapFechado() +
      '<rect x="4" y="94" width="124" height="8" rx="3" fill="#c9a26a"/><rect x="4" y="102" width="124" height="14" rx="2" fill="#a07c52"/><rect x="8" y="102" width="3" height="14" fill="#8a6a44"/><rect x="121" y="102" width="3" height="14" fill="#8a6a44"/>' +
      '<g class="plant-mini"><rect x="104" y="80" width="12" height="14" rx="2" fill="#d8d2c6"/><path d="M110 80 q-8 -10 -3 -16 q5 4 3 16 q8 -10 14 -6 q-6 8 -14 6z" fill="#5f7f4d"/></g>' +
      '</svg>' +
      (k === 'trabalhando' ? '<span class="bubble"><i></i><i></i><i></i></span>' : '') + (k === 'pendencia' ? '<span class="alert">!</span>' : '') +
      '<span class="seat-name">' + esc(ag.nome) + '</span><button type="button" class="hit" data-ag="' + esc(ag.id) + '" aria-label="' + esc(ag.nome) + '"></button></div>';
  }

  var total = 0;
  function caminhante(ag, st, i, n) {
    var camisa = CAMISAS[i % CAMISAS.length], calca = CALCAS[i % CALCAS.length], id = 'w' + (++uid);
    var estilo = '--w:' + (8 + (i % 4) * 1.6).toFixed(1) + 's;--d:-' + (i * 2.1).toFixed(1) + 's;--l:' + (14 + (i + 0.5) * (66 / n)).toFixed(1) + '%;--x:' + ((i % 2 ? -1 : 1) * 34) + 'px;';
    return '<button type="button" class="walker ' + (st.k === 'sem' ? 'sem' : '') + '" style="' + estilo + '" data-ag="' + esc(ag.id) + '" aria-label="' + esc(ag.nome) + ': ' + esc(st.t) + '"><span class="flip">' +
      '<svg viewBox="0 0 54 112"><defs><clipPath id="' + id + '"><circle cx="27" cy="19" r="16"/></clipPath></defs>' +
      '<ellipse cx="27" cy="109" rx="16" ry="3" fill="rgba(0,0,0,.35)"/>' +
      '<g class="leg a"><rect x="19" y="68" width="8" height="34" rx="4" fill="' + calca + '"/><rect x="17" y="99" width="12" height="6" rx="3" fill="#ece8e1"/></g>' +
      '<g class="leg b"><rect x="28" y="68" width="8" height="34" rx="4" fill="' + calca + '"/><rect x="26" y="99" width="12" height="6" rx="3" fill="#ece8e1"/></g>' +
      '<g class="arm a"><rect x="8" y="40" width="8" height="28" rx="4" fill="' + camisa + '"/><circle cx="12" cy="69" r="3.6" fill="' + PELE + '"/></g>' +
      '<rect x="14" y="36" width="26" height="38" rx="11" fill="' + camisa + '"/>' +
      '<circle cx="27" cy="19" r="17.5" fill="#fff"/><image href="assets/img/caxy/caxy-cabeca.webp" x="11" y="3" width="32" height="32" clip-path="url(#' + id + ')" preserveAspectRatio="xMidYMid slice"/>' +
      '<g class="arm b"><rect x="38" y="40" width="8" height="28" rx="4" fill="' + camisa + '"/><rect x="34" y="52" width="16" height="3.5" rx="1.7" transform="rotate(-90 42 54)" fill="none"/><rect x="40" y="56" width="11" height="15" rx="2" fill="url(#alu2)" stroke="#9aa0a8" stroke-width=".6"/><circle cx="42" cy="69" r="3.6" fill="' + PELE + '"/></g>' +
      '</svg></span><span class="nm">' + esc(ag.nome) + '</span></button>';
  }

  function render(params, mount) {
    var ags = (A.data.agentes && A.data.agentes.agentes) || [];
    var porId = {}; ags.forEach(function (a) { porId[a.id] = a; });
    var usados = {}; total = ags.length;
    var cont = { trabalhando: 0, espera: 0, pendencia: 0, sem: 0 };
    ags.forEach(function (a) { var s = estado(a); cont[preview ? 'trabalhando' : s.k]++; });

    var salasHtml = SALAS.map(function (sala) {
      var mesa = sala.agentes.map(function (id) { return porId[id]; }).filter(Boolean);
      var corpo = mesa.map(function (ag, i) { usados[ag.id] = 1; var st = estado(ag); var k = preview ? 'trabalhando' : st.k; return assento(ag, st, k, i, sala); }).join('');
      if (!mesa.length) corpo = '<div class="seat empty"><svg viewBox="0 0 132 118"><rect x="4" y="94" width="124" height="8" rx="3" fill="#c9a26a" opacity=".5"/><rect x="4" y="102" width="124" height="14" rx="2" fill="#a07c52" opacity=".5"/><rect x="40" y="30" width="52" height="64" rx="16" fill="#1f2630" opacity=".6"/></svg><span class="seat-name" style="color:#6b7684">sem agente registrado</span></div>';
      return '<section class="room"><div class="room-head"><b>' + esc(sala.nome) + '</b><span>' + esc(sala.desc) + '</span></div><div class="room-floor">' + corpo + '</div></section>';
    }).join('');

    var ficam = ags.filter(function (ag) { var k = preview ? 'trabalhando' : estado(ag).k; return k !== 'trabalhando' && k !== 'pendencia'; });
    var copa = ficam.map(function (ag, i) { return caminhante(ag, estado(ag), i, ficam.length); }).join('');
    var decor = '<div class="decor" style="left:2%"><svg width="120" height="64" viewBox="0 0 120 64"><rect x="0" y="22" width="120" height="34" rx="12" fill="#5b6470"/><rect x="8" y="8" width="104" height="30" rx="12" fill="#6b7480"/><rect x="6" y="52" width="6" height="10" fill="#2a2420"/><rect x="108" y="52" width="6" height="10" fill="#2a2420"/></svg></div>' +
      '<div class="decor" style="right:3%"><svg width="70" height="92" viewBox="0 0 70 92"><rect x="10" y="40" width="50" height="52" rx="6" fill="#d8d2c6"/><path d="M35 40 C20 20 26 6 35 0 C44 6 50 20 35 40" fill="#5f7f4d"/><path d="M35 40 C10 34 4 22 8 12 C24 14 32 26 35 40" fill="#6f9159"/><path d="M35 40 C60 34 66 22 62 12 C46 14 38 26 35 40" fill="#4f6e3f"/></svg></div>' +
      '<div class="decor" style="right:16%"><svg width="40" height="72" viewBox="0 0 40 72"><rect x="4" y="6" width="32" height="62" rx="5" fill="#cfd3d8"/><rect x="10" y="14" width="20" height="16" rx="3" fill="#2b3340"/><rect x="12" y="44" width="16" height="10" rx="2" fill="#8b9096"/></svg></div>';

    mount.innerHTML =
      '<div class="page-bar"><div><h1 class="page-title">Escritório virtual</h1></div><div class="bar-filters"><label class="switch"><input type="checkbox" id="of-prev"' + (preview ? ' checked' : '') + '><span>Pré-visualizar animação</span></label></div></div>' +
      (preview ? '<div class="sim-banner">SIMULAÇÃO — todos os personagens foram colocados nas mesas só para pré-visualizar. Não reflete execuções reais.</div>' : '') +
      '<div class="statbar"><div class="stat ok"><b class="num">' + cont.trabalhando + '</b><span>trabalhando</span></div><div class="stat"><b class="num">' + cont.espera + '</b><span>aguardando</span></div><div class="stat danger"><b class="num">' + cont.pendencia + '</b><span>com pendência</span></div><div class="stat"><b class="num">' + cont.sem + '</b><span>sem registro</span></div><div class="stat"><b class="num">' + ags.length + '</b><span>agentes</span></div></div>' +
      '<div class="office"><div class="office-rooms">' + salasHtml + '</div>' +
      '<div class="lounge"><div class="lounge-head"><b>Copa</b><span>Aguardando a próxima execução</span></div><div class="lounge-floor"><svg width="0" height="0" style="position:absolute"><defs><linearGradient id="alu2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e3e6ea"/><stop offset="1" stop-color="#b9bec6"/></linearGradient></defs></svg>' + decor + (copa || '<span class="lounge-empty">Todos os agentes estão em execução.</span>') + '</div></div></div>' +
      '<div class="card" id="of-info" style="margin-top:14px"><p class="caption">Toque em um personagem para ver os detalhes. A posição de cada um reflete o status registrado; quando o Muse (ou outro agente) reportar uma execução em andamento, ele vai para a mesa.</p></div>';

    mount.querySelector('#of-prev').addEventListener('change', function (e) { preview = e.target.checked; render(params, mount); });
    mount.addEventListener('click', function (e) {
      var b = e.target.closest('[data-ag]'); if (!b) return;
      var ag = porId[b.getAttribute('data-ag')]; if (!ag) return;
      var st = estado(ag); var ex = st.ex;
      mount.querySelector('#of-info').innerHTML = '<div class="card-head"><h3 class="card-title">' + esc(ag.nome) + '</h3><span class="badge ' + (st.k === 'pendencia' ? 'badge-danger' : st.k === 'trabalhando' ? 'badge-success' : 'badge-neutral') + '">' + esc(st.t) + '</span></div>' +
        '<p class="secondary">' + esc(ag.especialidade || '') + '</p>' +
        '<p class="mt-2"><b>Última execução:</b> ' + (ex ? esc(A.utils.fmtDateTime(ex.inicio)) + ' — ' + esc(ex.tarefa || '') + ' (' + esc(ex.resultado) + ')' : 'não registrada') + '</p>' +
        (ex && ex.erro ? '<p class="mt-2" style="color:var(--danger)">' + esc(ex.erro) + '</p>' : '') +
        (ag.horario ? '<p class="mt-2"><b>Programação:</b> diária às ' + esc(ag.horario) + '</p>' : '') +
        (ag.plataforma ? '<p class="mt-2"><b>Plataforma:</b> ' + esc(ag.plataforma) + '</p>' : '');
    });
  }
  A.registerPage({ id: 'escritorio', rota: '/escritorio', titulo: 'Escritório virtual', data: ['agentes', 'rotinas'], render: render });
})();

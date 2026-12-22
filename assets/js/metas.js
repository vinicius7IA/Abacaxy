/* metas.js — a ÚNICA forma de calcular e mostrar as metas (mural do Escritório e página Objetivos).
   Metas certas (Presidente, 07/12/2026):
     • cada canal do YouTube: 10 mil inscritos E monetizar (1.000 inscritos + 4.000 horas);
     • cada Instagram: 50 mil seguidores;
     • Shopee: R$ 100 mil em 6 meses;
     • planos a pagar todo mês: Muse Maximum (R$ 539) e Muse Code — conta a pagar, não receita.
   Números vêm do painel (canais.metricas, Financeiro) e, sem leitura nova, do snapshot da meta. Sem dado = "não disponível". */
(function () {
  'use strict';
  var A = window.Abacaxi;
  if (!A) return;
  var esc = A.utils.escapeHtml;
  function horas(v) { return v == null ? '—' : Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' h'; }
  function mesBR(k) { return k.split('-').reverse().join('/'); }
  var GRUPOS = [
    ['youtube', '▶️ Canais do YouTube: 10 mil inscritos e monetizar'],
    ['instagram', '📸 Instagram: 50 mil seguidores em cada perfil'],
    ['shopee', '🛒 Shopee'],
    ['planos', '🧾 Planos a pagar todo mês']
  ];

  function calcular() {
    var metas = (A.data.metas && A.data.metas.metas) || [];
    var canais = (A.data.canais && A.data.canais.canais) || [], porCanal = {};
    canais.forEach(function (c) { porCanal[c.id] = c; });
    var fin = A.financeiro || [], mes = new Date().toISOString().slice(0, 7);
    var feitos = fin.filter(function (f) { return f.status !== 'previsto'; });
    var out = [];
    metas.forEach(function (m) {
      var c = m.canal_id ? porCanal[m.canal_id] : null, mt = (c && c.metricas) || {}, at = m.atual || {};
      var nomeCanal = c ? c.nome.replace(/\s*\(Kids\)$/, '') : '';
      var base = { id: m.id, grupo: m.grupo || 'outros', prazo: m.prazo || null, logo: c ? c.logo_url : null, alerta: m.pendencia || null, meta: m };
      if (/^youtube-10k-/.test(m.id)) {
        var ins = mt.inscritos != null ? mt.inscritos : at.inscritos;
        out.push(Object.assign(base, { titulo: nomeCanal || m.titulo, sub: '10 mil inscritos', emoji: '▶️',
          barras: [{ rot: 'Inscritos', atual: ins, alvo: m.alvo_inscritos || 10000, fmt: A.utils.fmtInt }],
          fonte: ins == null ? (mt.nota_inscritos || 'O YouTube não mostra os inscritos deste canal.') : 'YouTube · ' + A.utils.fmtDate(mt.data || m.atualizado_em) }));
      } else if (/^monetizacao-/.test(m.id)) {
        var ins2 = mt.inscritos != null ? mt.inscritos : at.inscritos, hs = mt.horas_exibicao != null ? mt.horas_exibicao : at.horas;
        out.push(Object.assign(base, { titulo: nomeCanal || m.titulo, sub: 'Monetizar no YouTube', emoji: '💰',
          barras: [{ rot: 'Inscritos', atual: ins2, alvo: m.alvo_inscritos || 1000, fmt: A.utils.fmtInt }, { rot: 'Horas de exibição', atual: hs, alvo: m.alvo_horas || 4000, fmt: horas }],
          fonte: (m.nota_atual || (hs == null ? 'Horas: não disponível (sem leitura do YouTube Studio).' : '')) || ('YouTube · ' + A.utils.fmtDate(mt.data || m.atualizado_em)) }));
      } else if (/^instagram-50k-/.test(m.id)) {
        var handle = (c && c.instagram) || m.instagram || null, seg = handle ? (mt.instagram_seguidores != null ? mt.instagram_seguidores : at.seguidores) : null;
        out.push(Object.assign(base, { titulo: nomeCanal || m.titulo, sub: handle ? handle : 'Instagram ainda não cadastrado', emoji: '📸',
          barras: [{ rot: 'Seguidores', atual: seg, alvo: m.alvo_seguidores || 50000, fmt: A.utils.fmtInt }],
          fonte: handle ? (m.fonte || 'Instagram') + ' · ' + A.utils.fmtDate(m.atualizado_em) : 'Cadastre o Instagram deste canal para acompanhar os seguidores.' }));
      } else if (m.id === 'shopee-100k') {
        var vendas = feitos.filter(function (f) { return f.tipo === 'receita' && /shopee|afiliad/i.test((f.categoria || '') + ' ' + (f.descricao || '')); });
        var tot = vendas.reduce(function (s, f) { return s + Number(f.valor || 0); }, 0);
        out.push(Object.assign(base, { titulo: 'Shopee', sub: 'R$ 100 mil em 6 meses', emoji: '🛒',
          barras: [{ rot: 'Vendas por links de afiliado', atual: vendas.length ? tot : at.vendas_brl, alvo: m.alvo_vendas_brl || 100000, fmt: A.utils.fmtBRL }],
          fonte: vendas.length ? vendas.length + ' lançamentos no Financeiro' : 'Nenhuma venda registrada ainda' }));
      } else if (m.tipo === 'plano') {
        var re = m.id === 'plano-muse-code' ? /muse\s*code/i : /maximum/i;
        var pagos = feitos.filter(function (f) { return f.tipo === 'despesa' && String(f.data || '').slice(0, 7) === mes && re.test((f.descricao || '') + ' ' + (f.categoria || '')); });
        var pago = pagos.reduce(function (s, f) { return s + Number(f.valor || 0); }, 0);
        out.push(Object.assign(base, { titulo: m.titulo, sub: 'Plano a pagar · ' + A.utils.fmtBRL(m.valor_mensal_brl) + '/mês', emoji: '🧾', plano: true,
          barras: [{ rot: 'Pago em ' + mesBR(mes), atual: pago, alvo: m.valor_mensal_brl, fmt: A.utils.fmtBRL }],
          fonte: (pagos.length ? 'Pagamento lançado no Financeiro.' : 'Nenhum pagamento lançado no Financeiro em ' + mesBR(mes) + '.') + ' Fonte do valor: ' + (m.fonte || '—') }));
      }
    });
    return out;
  }

  function card(mt) {
    var hoje = Date.now();
    var dias = mt.prazo ? Math.ceil((new Date(mt.prazo + 'T23:59:59-03:00').getTime() - hoje) / 864e5) : null;
    return '<article class="meta-card' + (mt.plano ? ' meta-plano' : '') + '"><div class="meta-h">' +
      (mt.logo ? '<img class="meta-logo" src="' + esc(mt.logo) + '" alt="" loading="lazy">' : '<span class="meta-em" aria-hidden="true">' + mt.emoji + '</span>') +
      '<div><h3>' + esc(mt.titulo) + '</h3><span class="meta-sub">' + esc(mt.sub || '') + '</span></div></div>' +
      mt.barras.map(function (b) {
        var tem = b.atual != null, pct = tem && b.alvo ? Math.min(100, b.atual / b.alvo * 100) : 0, falta = tem ? Math.max(0, b.alvo - b.atual) : null;
        return '<div class="meta-b"><div class="meta-l"><span>' + esc(b.rot) + '</span><b>' + (tem ? b.fmt(b.atual) : 'não disponível') + ' <small>/ ' + b.fmt(b.alvo) + '</small></b></div>' +
          '<div class="meta-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct.toFixed(1) + '"><i data-estilo="width:' + (tem ? Math.max(pct, 0.8) : 0) + '%"></i></div>' +
          '<div class="meta-f"><span>' + (tem ? (pct < 10 ? pct.toFixed(1).replace('.', ',') : Math.round(pct)) + '%' : '—') + '</span><span>' + (falta != null ? (mt.plano ? (falta ? 'Falta pagar ' : 'Pago ✓') + (falta ? b.fmt(falta) : '') : 'Faltam ' + b.fmt(falta)) : '') + '</span></div></div>';
      }).join('') +
      (mt.plano ? '' : '<p class="meta-p">' + (dias != null ? (dias >= 0 ? '⏳ ' + dias + ' dias · até ' + A.utils.fmtDate(mt.prazo) : '⚠️ prazo vencido em ' + A.utils.fmtDate(mt.prazo)) : 'Sem prazo definido') + '</p>') +
      (mt.alerta ? '<p class="meta-alerta">⚠️ ' + esc(mt.alerta) + '</p>' : '') +
      '<p class="meta-fonte">' + esc(mt.fonte || '') + '</p></article>';
  }

  /* Mural (Escritório) e Objetivos usam o mesmo HTML, agrupado. */
  function html(opts) {
    var ms = calcular();
    if (!ms.length) return '<p class="caption">Metas não disponíveis.</p>';
    return GRUPOS.map(function (g) {
      var lst = ms.filter(function (m) { return m.grupo === g[0]; });
      if (!lst.length) return '';
      if (g[0] === 'youtube') {
        /* um cartão por canal: 10 mil + monetizar juntos */
        var porCanal = {};
        lst.forEach(function (m) { var k = m.meta.canal_id; (porCanal[k] = porCanal[k] || []).push(m); });
        lst = Object.keys(porCanal).map(function (k) {
          var dois = porCanal[k], dez = dois.filter(function (m) { return /^youtube-10k/.test(m.id); })[0], mon = dois.filter(function (m) { return /^monetizacao/.test(m.id); })[0];
          var b = [];
          if (dez) b.push(Object.assign({}, dez.barras[0], { rot: 'Inscritos rumo a 10 mil' }));
          if (mon) mon.barras.forEach(function (x) { b.push(Object.assign({}, x, { rot: 'Monetizar: ' + x.rot.toLowerCase() })); });
          var m0 = dez || mon;
          return Object.assign({}, m0, { sub: '10 mil inscritos + monetizar', barras: b, prazo: null, fonte: [dez && dez.fonte, mon && mon.fonte].filter(Boolean).filter(function (v, i, a) { return a.indexOf(v) === i; }).join(' · ') });
        });
      }
      return '<div class="mural-grupo"><h3 class="mural-gt">' + g[1] + '</h3><div class="mural-grade' + (opts && opts.grade ? ' ' + opts.grade : '') + '">' + lst.map(card).join('') + '</div></div>';
    }).join('');
  }

  A.metas = { calcular: calcular, html: html, card: card };
})();

/* financeiro.js · #/financeiro · Módulo Financeiro (fluxo de caixa real).
   Fonte: tabela financeiro_lancamentos (Supabase) via /api/acao; sem backend, salva no navegador (marcado "local").
   Nada é estimado: sem lançamento, o valor aparece vazio. Recorrências (mensal/anual) se repetem a partir da data do lançamento. */
(function () {
  'use strict';
  var A = window.Abacaxi; if (!A) return;
  var U = A.utils, esc = U.escapeHtml;
  var LS = 'abacaxy_financeiro_local';
  var CATS = {
    receita: [['adsense', 'AdSense / monetização'], ['afiliados', 'Afiliados'], ['patrocinio', 'Patrocínio / publi'], ['servicos', 'Serviços'], ['outros', 'Outros']],
    despesa: [['ia', 'IA e agentes'], ['voz', 'Voz / TTS'], ['ferramentas', 'Ferramentas e software'], ['infraestrutura', 'Hospedagem e banco'], ['freelancer', 'Freelancer'], ['anuncios', 'Anúncios'], ['dominio', 'Domínio'], ['impostos', 'Impostos e taxas'], ['outros', 'Outros']]
  };
  var MODELOS = [
    { r: 'Muse (agente)', tipo: 'despesa', categoria: 'ia', recorrencia: 'mensal' },
    { r: 'Voz / TTS', tipo: 'despesa', categoria: 'voz', recorrencia: 'mensal' },
    { r: 'Vercel', tipo: 'despesa', categoria: 'infraestrutura', recorrencia: 'mensal' },
    { r: 'Supabase', tipo: 'despesa', categoria: 'infraestrutura', recorrencia: 'mensal' },
    { r: 'Domínio', tipo: 'despesa', categoria: 'dominio', recorrencia: 'anual' },
    { r: 'AdSense', tipo: 'receita', categoria: 'adsense', recorrencia: 'nenhuma' },
    { r: 'Comissão Shopee', tipo: 'receita', categoria: 'afiliados', recorrencia: 'nenhuma' }
  ];
  var MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  function nomeCat(tipo, id) { var l = (CATS[tipo] || []).concat(CATS.receita, CATS.despesa); for (var i = 0; i < l.length; i++) if (l[i][0] === id) return l[i][1]; return id || 'Outros'; }
  function hoje() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function mesKey(d) { return String(d).slice(0, 7); }
  function addMes(k, n) { var y = +k.slice(0, 4), m = +k.slice(5, 7) - 1 + n; y += Math.floor(m / 12); m = ((m % 12) + 12) % 12; return y + '-' + String(m + 1).padStart(2, '0'); }
  function rotMes(k) { return MESES[+k.slice(5, 7) - 1] + '/' + k.slice(2, 4); }
  function local() { try { return JSON.parse(localStorage.getItem(LS) || '[]'); } catch (e) { return []; } }
  function salvarLocal(l) { localStorage.setItem(LS, JSON.stringify(l)); }
  function lancamentos() { return A.origem === 'supabase' ? (A.financeiro || []) : local(); }

  /* Expande recorrências em ocorrências mensais até o mês atual (+ o mês corrente). */
  function ocorrencias(lista, ate) {
    var out = [];
    lista.forEach(function (f) {
      var k = mesKey(f.data);
      if (f.recorrencia === 'mensal' || f.recorrencia === 'anual') {
        var passo = f.recorrencia === 'mensal' ? 1 : 12, g = 0;
        while (k <= ate && g++ < 240) { out.push({ mes: k, f: f, rec: k !== mesKey(f.data) }); k = addMes(k, passo); }
      } else out.push({ mes: k, f: f, rec: false });
    });
    return out;
  }

  function soma(oc, filtro) { return oc.filter(filtro).reduce(function (s, o) { return s + Number(o.f.valor || 0); }, 0); }

  function grafico(meses, oc) {
    var dados = meses.map(function (k) {
      return { k: k, r: soma(oc, function (o) { return o.mes === k && o.f.tipo === 'receita'; }), d: soma(oc, function (o) { return o.mes === k && o.f.tipo === 'despesa'; }) };
    });
    var max = Math.max.apply(null, dados.map(function (x) { return Math.max(x.r, x.d); }).concat([1]));
    var W = 760, H = 220, PB = 26, PT = 12, gw = W / dados.length, bw = Math.min(16, gw / 3);
    var y = function (v) { return PT + (H - PT - PB) * (1 - v / max); };
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="fin-chart" role="img" aria-label="Receitas e despesas dos últimos 12 meses">';
    [0, .5, 1].forEach(function (t) { var yy = y(max * t); svg += '<line x1="0" x2="' + W + '" y1="' + yy + '" y2="' + yy + '" class="fin-grid"/>'; });
    dados.forEach(function (x, i) {
      var cx = i * gw + gw / 2;
      if (x.r) svg += '<rect class="fin-r" x="' + (cx - bw - 1) + '" y="' + y(x.r) + '" width="' + bw + '" height="' + (H - PB - y(x.r)) + '" rx="3"><title>' + rotMes(x.k) + ' · receita ' + U.fmtBRL(x.r) + '</title></rect>';
      if (x.d) svg += '<rect class="fin-d" x="' + (cx + 1) + '" y="' + y(x.d) + '" width="' + bw + '" height="' + (H - PB - y(x.d)) + '" rx="3"><title>' + rotMes(x.k) + ' · despesa ' + U.fmtBRL(x.d) + '</title></rect>';
      svg += '<text x="' + cx + '" y="' + (H - 8) + '" class="fin-lbl">' + rotMes(x.k) + '</text>';
    });
    return svg + '</svg>';
  }

  function barras(mapa, total) {
    var ks = Object.keys(mapa).sort(function (a, b) { return Math.abs(mapa[b]) - Math.abs(mapa[a]); });
    if (!ks.length) return '<p class="caption">Sem lançamentos no período.</p>';
    return ks.map(function (k) {
      var v = mapa[k], pct = total ? Math.abs(v) / total * 100 : 0;
      return '<div class="fin-bar"><div class="fin-bar-top"><span>' + esc(k) + '</span><b class="num">' + U.fmtBRL(v) + '</b></div><div class="progress"><i data-estilo="width:' + Math.max(pct, 1).toFixed(1) + '%' + (v < 0 ? ';background:var(--danger,#f87171)' : '') + '"></i></div></div>';
    }).join('');
  }

  function render(params, mount) {
    var canais = (A.data.canais && A.data.canais.canais) || [];
    var eps = (A.data.episodios && A.data.episodios.episodios) || [];
    var nomeCanal = function (id) { var c = canais.filter(function (x) { return x.id === id; })[0]; return c ? c.nome : 'Geral'; };
    var filtro = mount._fin || (mount._fin = { tipo: '', canal: '', busca: '' });
    var lista = lancamentos();
    var atual = mesKey(hoje()), ano = atual.slice(0, 4);
    var meses = []; for (var i = 11; i >= 0; i--) meses.push(addMes(atual, -i));
    var oc = ocorrencias(lista, atual);
    var noMes = function (k, t) { return soma(oc, function (o) { return o.mes === k && o.f.tipo === t; }); };
    var rM = noMes(atual, 'receita'), dM = noMes(atual, 'despesa');
    var rAnt = noMes(addMes(atual, -1), 'receita'), dAnt = noMes(addMes(atual, -1), 'despesa');
    var rAno = soma(oc, function (o) { return o.mes.slice(0, 4) === ano && o.f.tipo === 'receita'; });
    var dAno = soma(oc, function (o) { return o.mes.slice(0, 4) === ano && o.f.tipo === 'despesa'; });
    var em12 = function (o) { return o.mes >= meses[0]; };
    var d12 = soma(oc, function (o) { return em12(o) && o.f.tipo === 'despesa'; });
    var pub12 = eps.filter(function (e) { return e.etapa >= 11 && (!e.data_publicacao || mesKey(e.data_publicacao) >= meses[0]); }).length;
    var vazio = !lista.length;
    var delta = function (a, b, inv) { if (!b) return '<span class="caption">sem mês anterior</span>'; var p = (a - b) / b * 100; if (!p) return '<span class="caption">igual ao mês anterior</span>'; return '<span class="' + ((p >= 0) !== !!inv ? 'up' : 'down') + '">' + (p >= 0 ? '▲ ' : '▼ ') + Math.abs(p).toFixed(0) + '% vs mês anterior</span>'; };

    var porCat = {}, porCanal = {}, base = 0;
    oc.filter(em12).forEach(function (o) {
      var s = o.f.tipo === 'receita' ? 1 : -1, v = Number(o.f.valor);
      var c = (o.f.tipo === 'receita' ? '↑ ' : '↓ ') + nomeCat(o.f.tipo, o.f.categoria); porCat[c] = (porCat[c] || 0) + s * v;
      var n = nomeCanal(o.f.canal_id); porCanal[n] = (porCanal[n] || 0) + s * v; base = Math.max(base, Math.abs(porCat[c]), Math.abs(porCanal[n]));
    });

    var vis = lista.filter(function (f) {
      return (!filtro.tipo || f.tipo === filtro.tipo) && (!filtro.canal || (f.canal_id || '') === filtro.canal) &&
        (!filtro.busca || (f.descricao + ' ' + f.categoria).toLowerCase().indexOf(filtro.busca.toLowerCase()) >= 0);
    });

    var kpi = function (rot, val, sub, cls) { return '<div class="card kpi-card"><div class="kpi-label">' + rot + '</div><div class="kpi-value num ' + (cls || '') + '">' + val + '</div><div class="kpi-sub">' + sub + '</div></div>'; };
    var res = rM - dM;
    var html =
      '<div class="page-bar"><div><h1 class="page-title">Financeiro</h1><p class="page-sub">Fluxo de caixa da operação: o que entra, o que sai e quanto sobra.</p></div>' +
      '<div class="bar-filters"><button class="btn btn-secondary btn-sm" data-csv type="button"' + (vazio ? ' disabled' : '') + '>Exportar CSV</button><button class="btn btn-secondary btn-sm" data-novo-tipo="receita" type="button">↑ Lançar receita</button><button class="btn btn-primary btn-sm" data-novo-tipo="despesa" type="button">↓ Lançar despesa</button></div></div>' +
      (A.origem !== 'supabase' ? '<div class="local-note">Modo demonstração: lançamentos ficam salvos só neste navegador.</div>' : '') +
      '<div class="kpi-grid fin-kpis">' +
      kpi('Receita · ' + rotMes(atual), vazio ? '—' : U.fmtBRL(rM), vazio ? 'sem lançamentos' : delta(rM, rAnt)) +
      kpi('Despesa · ' + rotMes(atual), vazio ? '—' : U.fmtBRL(dM), vazio ? 'sem lançamentos' : delta(dM, dAnt, true)) +
      kpi('Resultado do mês', vazio ? '—' : U.fmtBRL(res), vazio ? 'receita − despesa' : (rM ? 'margem ' + (res / rM * 100).toFixed(0) + '%' : 'sem receita no mês'), vazio ? '' : (res >= 0 ? 'pos' : 'neg')) +
      kpi('Acumulado ' + ano, vazio ? '—' : U.fmtBRL(rAno - dAno), vazio ? 'resultado no ano' : U.fmtBRL(rAno) + ' entrou · ' + U.fmtBRL(dAno) + ' saiu') +
      kpi('Custo por vídeo publicado', d12 && pub12 ? U.fmtBRL(d12 / pub12) : '—', d12 && pub12 ? pub12 + ' vídeos publicados em 12 meses' : 'precisa de despesas e vídeos publicados') +
      kpi('Lançamentos', U.fmtInt(lista.length), lista.filter(function (f) { return f.recorrencia !== 'nenhuma'; }).length + ' recorrentes') +
      '</div>';

    var pend = lista.filter(function (f) { return f.status === 'previsto'; }).sort(function (a, b) { return a.data < b.data ? -1 : 1; });
    var hj = hoje();
    var aPagar = pend.filter(function (f) { return f.tipo === 'despesa'; }).reduce(function (t, f) { return t + Number(f.valor || 0); }, 0);
    var aReceber = pend.filter(function (f) { return f.tipo === 'receita'; }).reduce(function (t, f) { return t + Number(f.valor || 0); }, 0);
    html += '<div class="card fin-pend"><div class="card-head"><div><h3 class="card-title">A pagar e a receber</h3><p class="caption">Lançamentos previstos. Quando pagar ou receber, clique em dar baixa.</p></div>' +
      '<div class="fin-pend-tot"><span>A pagar <b class="neg">' + U.fmtBRL(aPagar) + '</b></span><span>A receber <b class="pos">' + U.fmtBRL(aReceber) + '</b></span></div></div>' +
      (pend.length ? '<div class="fin-pend-lista">' + pend.map(function (f) {
        var venc = f.data < hj;
        return '<div class="fin-pend-item' + (venc ? ' venc' : '') + '"><span class="fin-pend-data">' + U.fmtDate(f.data) + (venc ? '<small>vencido</small>' : '') + '</span>' +
          '<span class="fin-pend-desc"><b>' + esc(f.descricao) + '</b><small>' + esc(nomeCat(f.tipo, f.categoria)) + '</small></span>' +
          '<span class="num ' + (f.tipo === 'receita' ? 'pos' : 'neg') + '">' + (f.tipo === 'receita' ? '+ ' : '− ') + U.fmtBRL(f.valor) + '</span>' +
          '<button class="btn btn-secondary btn-sm" type="button" data-baixa="' + esc(f.id) + '">' + (f.tipo === 'receita' ? 'Recebido' : 'Pago') + ' ✓</button></div>';
      }).join('') + '</div>' : '<p class="caption">Nada pendente. Lance com status "Previsto" para acompanhar aqui e dar baixa depois.</p>') + '</div>';

    if (vazio) {
      html += '<div class="card fin-vazio"><img src="assets/img/caxy/caxy-cabeca.webp" alt="" width="64" height="64"><div><h3 class="card-title">Comece registrando seus custos fixos</h3>' +
        '<p class="caption">Nenhum valor é estimado aqui. Escolha um modelo, informe o valor real e o Financeiro calcula resultado, margem e custo por vídeo. Agentes também podem lançar pelo MCP (<code>abacaxy_add_transaction</code>).</p>' +
        '<div class="fin-modelos">' + MODELOS.map(function (m, i) { return '<button class="chip" type="button" data-modelo="' + i + '">' + (m.tipo === 'receita' ? '↑ ' : '↓ ') + esc(m.r) + '</button>'; }).join('') + '</div></div></div>';
    } else {
      html += '<div class="card"><div class="card-head"><div><h3 class="card-title">Fluxo de caixa · 12 meses</h3><p class="caption">Recorrências mensais e anuais se repetem a partir da data do lançamento.</p></div><div class="fin-leg"><span><i class="fin-r"></i>Receita</span><span><i class="fin-d"></i>Despesa</span></div></div>' + grafico(meses, oc) + '</div>' +
        '<div class="layout-2"><div class="card"><div class="card-head"><h3 class="card-title">Por categoria · 12 meses</h3></div>' + barras(porCat, base) + '</div>' +
        '<div class="card"><div class="card-head"><h3 class="card-title">Resultado por canal · 12 meses</h3></div>' + barras(porCanal, base) + '</div></div>';
    }

    html += '<div class="card"><div class="card-head"><h3 class="card-title">Lançamentos</h3><div class="bar-filters">' +
      '<input class="input" type="search" placeholder="Buscar" data-f="busca" value="' + esc(filtro.busca) + '">' +
      '<select class="select" data-f="tipo"><option value="">Receitas e despesas</option><option value="receita"' + (filtro.tipo === 'receita' ? ' selected' : '') + '>Só receitas</option><option value="despesa"' + (filtro.tipo === 'despesa' ? ' selected' : '') + '>Só despesas</option></select>' +
      '<select class="select" data-f="canal"><option value="">Todos os canais</option>' + canais.map(function (c) { return '<option value="' + esc(c.id) + '"' + (filtro.canal === c.id ? ' selected' : '') + '>' + esc(c.nome) + '</option>'; }).join('') + '</select></div></div>' +
      (vis.length ? '<div class="table-wrap"><table class="fin-table"><thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Canal</th><th>Recorrência</th><th class="r">Valor</th><th></th></tr></thead><tbody>' +
        vis.map(function (f) {
          return '<tr><td class="num">' + U.fmtDate(f.data) + '</td><td><b>' + esc(f.descricao) + '</b>' + (f.status === 'previsto' ? ' <span class="badge badge-neutral">previsto</span>' : '') + '<div class="caption">por ' + esc(f.criado_por || '—') + (f.criado_tipo === 'agente' ? ' · agente' : '') + (f.fonte ? ' · ' + esc(f.fonte) : '') + '</div></td>' +
            '<td>' + esc(nomeCat(f.tipo, f.categoria)) + '</td><td>' + esc(nomeCanal(f.canal_id)) + '</td><td>' + ({ mensal: 'Mensal', anual: 'Anual' }[f.recorrencia] || '—') + '</td>' +
            '<td class="r num ' + (f.tipo === 'receita' ? 'pos' : 'neg') + '">' + (f.tipo === 'receita' ? '+ ' : '− ') + U.fmtBRL(f.valor) + '</td>' +
            '<td class="r"><button class="btn btn-ghost btn-sm" type="button" data-editar="' + esc(f.id) + '">Editar</button></td></tr>';
        }).join('') + '</tbody></table></div>'
        : '<p class="caption">' + (vazio ? 'Nenhum lançamento ainda.' : 'Nenhum lançamento com esses filtros.') + '</p>') +
      '</div><dialog class="dlg" id="fin-dlg"></dialog><div class="toast" id="fin-toast" hidden></div>';
    mount.innerHTML = html;
    ligar(mount, lista, canais);
  }

  function ligar(mount, lista, canais) {
    var dlg = mount.querySelector('#fin-dlg');
    function toast(t, erro) { var el = mount.querySelector('#fin-toast'); el.textContent = t; el.className = 'toast' + (erro ? ' erro' : ''); el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { el.hidden = true; }, 3200); }
    function rerender() { A.navigate ? A.navigate(location.hash.slice(1)) : render({}, mount); }
    function refazer() { render({}, mount); }
    mount.querySelectorAll('[data-f]').forEach(function (el) {
      el.addEventListener(el.tagName === 'INPUT' ? 'input' : 'change', function () {
        mount._fin[el.getAttribute('data-f')] = el.value;
        if (el.tagName === 'INPUT') { clearTimeout(mount._finT); mount._finT = setTimeout(function () { refazer(); var b = mount.querySelector('[data-f="busca"]'); if (b) { b.focus(); b.setSelectionRange(b.value.length, b.value.length); } }, 250); } else refazer();
      });
    });
    var csv = mount.querySelector('[data-csv]');
    if (csv) csv.onclick = function () {
      var linhas = [['data', 'tipo', 'categoria', 'canal', 'descricao', 'valor', 'recorrencia', 'status', 'fonte', 'criado_por']].concat(lista.map(function (f) {
        return [f.data, f.tipo, f.categoria, f.canal_id || '', f.descricao, String(f.valor).replace('.', ','), f.recorrencia, f.status, f.fonte || '', f.criado_por || ''];
      }));
      var txt = '﻿' + linhas.map(function (l) { return l.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(';'); }).join('\n');
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv' })); a.download = 'abacaxy-financeiro-' + hoje() + '.csv'; a.click();
    };
    function abrir(f) {
      var t = f.tipo || 'despesa';
      var opcCat = function (tp, sel) { return CATS[tp].map(function (c) { return '<option value="' + c[0] + '"' + (sel === c[0] ? ' selected' : '') + '>' + c[1] + '</option>'; }).join(''); };
      dlg.innerHTML = '<div class="dlg-head"><div><span class="kc-canal">Financeiro</span><h3>' + (f.id ? 'Editar lançamento' : 'Novo lançamento') + '</h3></div><button class="btn btn-ghost btn-icon" data-fechar type="button" aria-label="Fechar">✕</button></div>' +
        '<form class="fin-form" novalidate>' +
        '<div class="seg" role="radiogroup"><label><input type="radio" name="tipo" value="despesa"' + (t === 'despesa' ? ' checked' : '') + '><span>↓ Despesa</span></label><label><input type="radio" name="tipo" value="receita"' + (t === 'receita' ? ' checked' : '') + '><span>↑ Receita</span></label></div>' +
        '<label class="fld"><span>Descrição</span><input class="input" name="descricao" required maxlength="160" value="' + esc(f.descricao || '') + '" placeholder="Ex.: Assinatura ElevenLabs"></label>' +
        '<div class="fld-row"><label class="fld"><span>Valor (R$)</span><input class="input num" name="valor" inputmode="decimal" required value="' + (f.valor != null ? String(f.valor).replace('.', ',') : '') + '" placeholder="0,00"></label>' +
        '<label class="fld"><span>Data</span><input class="input" type="date" name="data" required value="' + esc(f.data || hoje()) + '"></label></div>' +
        '<div class="fld-row"><label class="fld"><span>Categoria</span><select class="select" name="categoria">' + opcCat(t, f.categoria) + '</select></label>' +
        '<label class="fld"><span>Canal</span><select class="select" name="canal_id"><option value="">Geral (todos)</option>' + canais.map(function (c) { return '<option value="' + esc(c.id) + '"' + (f.canal_id === c.id ? ' selected' : '') + '>' + esc(c.nome) + '</option>'; }).join('') + '</select></label></div>' +
        '<div class="fld-row"><label class="fld"><span>Recorrência</span><select class="select" name="recorrencia"><option value="nenhuma">Única</option><option value="mensal"' + (f.recorrencia === 'mensal' ? ' selected' : '') + '>Todo mês</option><option value="anual"' + (f.recorrencia === 'anual' ? ' selected' : '') + '>Todo ano</option></select></label>' +
        '<label class="fld"><span>Status</span><select class="select" name="status"><option value="realizado">Realizado (pago/recebido)</option><option value="previsto"' + (f.status === 'previsto' ? ' selected' : '') + '>Previsto</option></select></label></div>' +
        '<label class="fld"><span>Fonte / comprovante <small>(opcional)</small></span><input class="input" name="fonte" maxlength="200" value="' + esc(f.fonte || '') + '" placeholder="Fatura, extrato, link do painel…"></label>' +
        '<p class="fin-erro" hidden></p>' +
        '<div class="dlg-acoes">' + (f.id ? '<button class="btn btn-ghost btn-sm fin-del" type="button" data-remover>Remover</button>' : '<span></span>') + '<div><button class="btn btn-secondary btn-sm" type="button" data-fechar>Cancelar</button> <button class="btn btn-primary btn-sm" type="submit">Salvar</button></div></div></form>';
      dlg.showModal();
      var form = dlg.querySelector('form'), erro = dlg.querySelector('.fin-erro');
      dlg.querySelectorAll('[data-fechar]').forEach(function (b) { b.onclick = function () { dlg.close(); }; });
      form.querySelectorAll('[name=tipo]').forEach(function (r) { r.onchange = function () { form.categoria.innerHTML = opcCat(r.value); }; });
      setTimeout(function () { (f.descricao ? form.valor : form.descricao).focus(); }, 30);
      var rem = dlg.querySelector('[data-remover]');
      if (rem) rem.onclick = function () {
        if (!confirm('Remover "' + f.descricao + '"?')) return;
        salvar({ remover: f.id }).then(function () { dlg.close(); toast('Lançamento removido'); });
      };
      form.onsubmit = function (ev) {
        ev.preventDefault();
        var v = Number(String(form.valor.value).replace(/\./g, '').replace(',', '.'));
        if (!form.descricao.value.trim()) { erro.textContent = 'Informe a descrição.'; erro.hidden = false; form.descricao.focus(); return; }
        if (!(v > 0)) { erro.textContent = 'Informe um valor maior que zero.'; erro.hidden = false; form.valor.focus(); return; }
        var l = { id: f.id || null, tipo: form.tipo.value, descricao: form.descricao.value.trim(), valor: Math.round(v * 100) / 100, data: form.data.value || hoje(), categoria: form.categoria.value, canal_id: form.canal_id.value || null, recorrencia: form.recorrencia.value, status: form.status.value, fonte: form.fonte.value.trim() || null };
        form.querySelector('[type=submit]').disabled = true;
        salvar({ lancamento: l }).then(function () { dlg.close(); toast(f.id ? 'Lançamento atualizado' : 'Lançamento salvo'); })
          .catch(function (e) { erro.textContent = e.message; erro.hidden = false; form.querySelector('[type=submit]').disabled = false; });
      };
    }
    function salvar(op) {
      if (A.origem === 'supabase') {
        var p = op.remover ? A.api('/api/acao', { acao: 'fin_remover', id: op.remover }) : A.api('/api/acao', { acao: 'fin_lancar', lancamento: op.lancamento });
        return p.then(function (r) {
          var l = A.financeiro || [];
          if (op.remover) A.financeiro = l.filter(function (x) { return x.id !== op.remover; });
          else { var novo = Object.assign({}, op.lancamento, { id: r.id, valor: r.valor_centavos / 100, criado_por: r.criado_por, criado_tipo: r.criado_tipo }); A.financeiro = [novo].concat(l.filter(function (x) { return x.id !== r.id; })).sort(function (a, b) { return a.data < b.data ? 1 : -1; }); }
          refazer();
        });
      }
      var l = local();
      if (op.remover) l = l.filter(function (x) { return x.id !== op.remover; });
      else { var n = Object.assign({}, op.lancamento, { id: op.lancamento.id || 'local-' + Date.now(), criado_por: 'Você (local)', criado_tipo: 'humano' }); l = [n].concat(l.filter(function (x) { return x.id !== n.id; })).sort(function (a, b) { return a.data < b.data ? 1 : -1; }); }
      salvarLocal(l); refazer(); return Promise.resolve();
    }
    mount.querySelectorAll('[data-novo-tipo]').forEach(function (b) { b.onclick = function () { abrir({ tipo: b.getAttribute('data-novo-tipo') }); }; });
    mount.querySelectorAll('[data-baixa]').forEach(function (b) {
      b.onclick = function () {
        var f = lista.filter(function (x) { return String(x.id) === b.getAttribute('data-baixa'); })[0]; if (!f) return;
        b.disabled = true;
        salvar({ lancamento: Object.assign({}, f, { status: 'realizado' }) }).then(function () { toast('Baixa registrada: ' + f.descricao); })
          .catch(function (e) { b.disabled = false; toast(e.message, true); });
      };
    });
    mount.querySelectorAll('[data-modelo]').forEach(function (b) { b.onclick = function () { var m = MODELOS[+b.getAttribute('data-modelo')]; abrir({ tipo: m.tipo, categoria: m.categoria, recorrencia: m.recorrencia, descricao: m.r }); }; });
    mount.querySelectorAll('[data-editar]').forEach(function (b) { b.onclick = function () { abrir(lista.filter(function (x) { return String(x.id) === b.getAttribute('data-editar'); })[0] || {}); }; });
    void rerender;
  }

  A.registerPage({ id: 'financeiro', rota: '/financeiro', titulo: 'Financeiro', data: ['canais', 'episodios', 'metricas'], render: render });
})();

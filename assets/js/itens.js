/* itens.js · guarda no servidor o que o dono cria no painel (lives, prompts, templates, brand book por canal).
   A.itens.listar(tipo) · A.itens.salvar(tipo, dados, id?) · A.itens.remover(tipo, id) · A.itens.formulario(...) */
(function () {
  'use strict';
  var A = window.Abacaxi; if (!A) return;
  var esc = A.utils.escapeHtml;
  var CACHE = {};
  function listar(tipo, forcar) {
    if (CACHE[tipo] && !forcar) return Promise.resolve(CACHE[tipo]);
    return A.api('/api/acao', { acao: 'itens', op: 'listar', tipo: tipo }).then(function (l) { CACHE[tipo] = l || []; return CACHE[tipo]; });
  }
  function salvar(tipo, dados, id) {
    return A.api('/api/acao', { acao: 'itens', op: 'salvar', tipo: tipo, id: id || null, dados: dados }).then(function (r) { delete CACHE[tipo]; return r; });
  }
  function remover(tipo, id) {
    return A.api('/api/acao', { acao: 'itens', op: 'remover', tipo: tipo, id: id }).then(function (r) { delete CACHE[tipo]; return r; });
  }
  /* campos: [{k, rot, tipo:'text'|'textarea'|'select'|'datetime-local'|'number'|'color', op:[[v,rot]], dica, obrig}] */
  function campoHTML(c, v) {
    var id = 'it-' + c.k, val = v == null ? '' : v;
    var rot = '<label class="it-rot" for="' + id + '">' + esc(c.rot) + (c.obrig ? ' <span aria-hidden="true">*</span>' : '') + '</label>';
    var inp;
    if (c.tipo === 'textarea') inp = '<textarea class="input" id="' + id + '" name="' + c.k + '" rows="' + (c.linhas || 4) + '"' + (c.obrig ? ' required' : '') + ' placeholder="' + esc(c.dica || '') + '">' + esc(val) + '</textarea>';
    else if (c.tipo === 'select') inp = '<select class="select" id="' + id + '" name="' + c.k + '">' + c.op.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(val) === String(o[0]) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>';
    else inp = '<input class="input" id="' + id + '" name="' + c.k + '" type="' + (c.tipo || 'text') + '"' + (c.tipo === 'number' ? ' step="any" min="0"' : '') + (c.obrig ? ' required' : '') + ' value="' + esc(val) + '" placeholder="' + esc(c.dica || '') + '">';
    return '<div class="it-campo' + (c.meia ? ' meia' : '') + '">' + rot + inp + '</div>';
  }
  /* abre um formulário num <dialog>; devolve os dados ao salvar */
  function formulario(dlg, titulo, rotulo, campos, valores, aoSalvar, aoRemover) {
    valores = valores || {};
    dlg.className = 'dlg it-dlg';
    dlg.innerHTML = '<form method="dialog" class="it-form"><div class="dlg-head"><div><span class="kc-canal">' + esc(rotulo) + '</span><h3>' + esc(titulo) + '</h3></div><button class="btn btn-ghost btn-icon" type="button" data-x aria-label="Fechar">✕</button></div>' +
      '<div class="it-campos">' + campos.map(function (c) { return campoHTML(c, valores[c.k]); }).join('') + '</div>' +
      '<p class="caption it-msg" role="status"></p>' +
      '<div class="it-acoes">' + (aoRemover ? '<button type="button" class="btn btn-ghost btn-sm it-del" data-del>Apagar</button>' : '<span></span>') +
      '<div><button type="button" class="btn btn-secondary btn-sm" data-x>Cancelar</button> <button type="submit" class="btn btn-primary btn-sm">Salvar</button></div></div></form>';
    var f = dlg.querySelector('form'), msg = dlg.querySelector('.it-msg');
    dlg.querySelectorAll('[data-x]').forEach(function (b) { b.onclick = function () { dlg.close(); }; });
    dlg.onclick = function (ev) { if (ev.target === dlg) dlg.close(); };
    f.onsubmit = function (ev) {
      ev.preventDefault();
      var d = {}; campos.forEach(function (c) { var el = f.elements[c.k]; var v = el ? el.value.trim() : ''; d[c.k] = c.tipo === 'number' ? (v === '' ? null : Number(v)) : v; });
      var falta = campos.filter(function (c) { return c.obrig && (d[c.k] === '' || d[c.k] == null); })[0];
      if (falta) { msg.textContent = 'Preencha: ' + falta.rot; return; }
      var bt = f.querySelector('[type=submit]'); bt.disabled = true; msg.textContent = 'Salvando…';
      Promise.resolve(aoSalvar(d)).then(function () { dlg.close(); }).catch(function (e) { msg.textContent = 'Não salvei: ' + e.message; bt.disabled = false; });
    };
    var del = dlg.querySelector('[data-del]');
    if (del) del.onclick = function () {
      if (!confirm('Apagar este item? Não dá para desfazer.')) return;
      del.disabled = true; Promise.resolve(aoRemover()).then(function () { dlg.close(); }).catch(function (e) { msg.textContent = 'Não apaguei: ' + e.message; del.disabled = false; });
    };
    if (!dlg.open) dlg.showModal();
    var pri = dlg.querySelector('input,textarea,select'); if (pri) pri.focus();
  }
  function copiar(texto, bt) {
    var ok = function () { if (bt) { var t = bt.textContent; bt.textContent = 'Copiado ✓'; setTimeout(function () { bt.textContent = t; }, 1200); } };
    if (navigator.clipboard) navigator.clipboard.writeText(texto).then(ok, function () { prompt('Copie o texto:', texto); });
    else prompt('Copie o texto:', texto);
  }
  A.itens = { listar: listar, salvar: salvar, remover: remover, formulario: formulario, copiar: copiar };
})();

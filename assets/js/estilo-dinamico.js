/* Estilo dinamico sem atributo style= (CSP style-src-attr 'none').
   O painel gera largura/cor/top dinamicos em innerHTML; em vez de
   data-estilo="width:..%;background:..", o HTML traz data-estilo="..." e
   este aplicador passa as declaracoes p/ CSSOM (el.style.setProperty),
   que o CSP permite. Carregado no <head> p/ observar desde o inicio. */
(function () {
  'use strict';
  // "width:40%;background:#abc" -> [["width","40%"],["background","#abc"]]
  // Respeita parenteses/aspas (url("...;...") nao quebra no ; interno).
  function analisar(texto) {
    var decls = [], atual = '', prof = 0, aspas = '';
    for (var i = 0; i < texto.length; i++) {
      var ch = texto[i];
      if (aspas) { atual += ch; if (ch === aspas) aspas = ''; continue; }
      if (ch === '"' || ch === "'") { aspas = ch; atual += ch; continue; }
      if (ch === '(') prof++;
      if (ch === ')') prof = Math.max(0, prof - 1);
      if (ch === ';' && prof === 0) { decls.push(atual); atual = ''; continue; }
      atual += ch;
    }
    if (atual.trim()) decls.push(atual);
    var pares = [];
    decls.forEach(function (d) {
      var corte = d.indexOf(':');
      if (corte < 1) return;
      var prop = d.slice(0, corte).trim().toLowerCase();
      var valor = d.slice(corte + 1).trim();
      // so propriedade CSS plausivel (inclui custom --x); valor sem
      // fechar declaracao nem importar nada
      if (!/^(--)?[a-z][a-z0-9-]*$/.test(prop) || !valor) return;
      if (/expression\s*\(|javascript:/i.test(valor)) return;
      pares.push([prop, valor]);
    });
    return pares;
  }
  function aplicar(el) {
    var texto = el.getAttribute && el.getAttribute('data-estilo');
    if (texto == null) return;
    el.removeAttribute('data-estilo');
    if (!el.style || !el.style.setProperty) return;
    analisar(texto).forEach(function (p) {
      try { el.style.setProperty(p[0], p[1]); } catch (e) { /* valor invalido: ignora */ }
    });
  }
  function varrer(raiz) {
    if (!raiz || raiz.nodeType !== 1) return;
    aplicar(raiz);
    var filhos = raiz.querySelectorAll ? raiz.querySelectorAll('[data-estilo]') : [];
    for (var i = 0; i < filhos.length; i++) aplicar(filhos[i]);
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { analisar: analisar };
    return;
  }
  var obs = new MutationObserver(function (mutacoes) {
    mutacoes.forEach(function (m) {
      if (m.type === 'attributes') { aplicar(m.target); return; }
      m.addedNodes.forEach(varrer);
    });
  });
  obs.observe(document.documentElement, {
    childList: true, subtree: true,
    attributes: true, attributeFilter: ['data-estilo']
  });
  if (document.readyState !== 'loading') varrer(document.documentElement);
  else document.addEventListener('DOMContentLoaded', function () { varrer(document.documentElement); });
})();

// Passos do onboarding calculados do estado real (api/cliente.js), sem rede: node tests/onboarding-passos.test.js
const assert = require('assert');
const handler = require('../api/cliente');
const passos = handler.passos;
assert.strictEqual(typeof passos, 'function', 'cliente.js deve exportar passos para teste');

const base = (extra) => Object.assign({
  conexoes: {},
  empresa: { perfil: {}, mcp_ligado: false },
  videos: [],
}, extra);
const porId = (lista, id) => lista.find((x) => x.id === id);

// Começo de conta: nada pronto além da conta; Escritório não está pronto nem liberado.
let ps = passos(base());
assert.strictEqual(porId(ps, 'conta').feito, true);
assert.strictEqual(porId(ps, 'escritorio').feito, false);
assert.strictEqual(porId(ps, 'escritorio').liberado, false);

// Quase lá (faltando só o primeiro vídeo): Escritório segue não pronto.
const quase = base({
  conexoes: {
    muse: { status: 'conectado' }, muse_agente: { status: 'conectado' },
    youtube: { status: 'conectado' }, instagram: { status: 'conectado' }, shopee: { status: 'conectado' },
  },
  empresa: { mcp_ligado: true, perfil: { canal_nome: 'Canal', nicho: 'financas', publico: 'mulheres', voz: 'carol', formato: 'longo', estilo: 'direto' } },
  videos: [],
});
ps = passos(quase);
assert.strictEqual(porId(ps, 'video').feito, false);
assert.strictEqual(porId(ps, 'escritorio').feito, false);

// Tudo pronto (com o primeiro vídeo na produção): os 9 passos fecham, Escritório incluso.
ps = passos({ ...quase, videos: [{ tema: 'Teste' }] });
assert.strictEqual(ps.length, 9);
assert.ok(ps.every((x) => x.feito), 'todos os passos feitos: ' + ps.map((x) => x.id + '=' + x.feito).join(','));
assert.ok(ps.every((x) => x.liberado), 'todos os passos liberados');

console.log('onboarding-passos.test.js: OK');

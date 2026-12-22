// abacaxy_responder_problema: fechar problema do app exige evidência; nada é apagado.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { validarRespostaProblema } = require('../api/mcp.js');

// Caminho feliz: padrão resolvido, resposta aparada e limitada.
assert.deepStrictEqual(
  validarRespostaProblema({ id: 4, resposta: '  Corrigido no PR#6/#7, provado via MCP.  ', agente_id: 'desenvolvedor-abacaxy' }),
  { id: 4, status: 'resolvido', resposta: 'Corrigido no PR#6/#7, provado via MCP.' });
assert.strictEqual(validarRespostaProblema({ id: '5', status: 'descartado', resposta: 'Duplicado do id6, mesmo pedido.', agente_id: 'x' }).status, 'descartado');
assert.strictEqual(validarRespostaProblema({ id: 7, status: 'aberto', resposta: 'Voltou a falhar em produção hoje.', agente_id: 'x' }).status, 'aberto');
assert.strictEqual(validarRespostaProblema({ id: 1, resposta: 'x'.repeat(5000), agente_id: 'x' }).resposta.length, 4000);

// Sem id, sem resposta/evidência, status inventado ou sem agente: recusa antes do banco.
assert.throws(() => validarRespostaProblema({ resposta: 'corrigido e provado', agente_id: 'x' }), /id do problema/);
assert.throws(() => validarRespostaProblema({ id: 0, resposta: 'corrigido e provado', agente_id: 'x' }), /id do problema/);
assert.throws(() => validarRespostaProblema({ id: 4, resposta: 'ok', agente_id: 'x' }), /resposta obrigatória/);
assert.throws(() => validarRespostaProblema({ id: 4, agente_id: 'x' }), /resposta obrigatória/);
assert.throws(() => validarRespostaProblema({ id: 4, status: 'fechado', resposta: 'corrigido e provado', agente_id: 'x' }), /status inválido/);
assert.throws(() => validarRespostaProblema({ id: 4, resposta: 'corrigido e provado' }), /agente_id/);

// Ferramenta exposta no MCP reusando a RPC que o banco já tinha (migration 012), sem migration nova.
const mcp = fs.readFileSync(path.join(__dirname, '..', 'api/mcp.js'), 'utf8');
assert.ok(mcp.includes("name: 'abacaxy_responder_problema'"));
assert.ok(mcp.includes("rpc('abacaxi_problema', { p_payload: { id: v.id, status: v.status, resposta: v.resposta"));
assert.ok(mcp.includes('problema nunca fecha sem evidência'));

console.log('responder-problema OK');

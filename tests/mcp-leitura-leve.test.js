// Nenhuma ferramenta MCP pode custar a leitura geral (raiz do 57014): as ultimas 5
// (fallback do create_channel, finance_summary, minha_rotina, agenda_reunioes) pedem
// so os datasets/secoes que usam, via lerParcial (fallback sem a migration 057).
// Sem rede: confere a fonte, como os testes do sync/chat.
const assert = require('assert'); const fs = require('fs'); const path = require('path');
const mcp = fs.readFileSync(path.join(__dirname, '../api/mcp.js'), 'utf8');
assert.ok(!mcp.includes("rpc('abacaxi_read'"), 'mcp sem leitura geral direta');
// create_channel (reserva sem migration 044): le e rele so o dataset canais
assert.strictEqual((mcp.match(/lerParcial\(\['canais'\]\)/g) || []).length >= 3, true);
// finance_summary: so a secao financeiro
assert.ok(mcp.includes("lerParcial([], ['financeiro'])"));
// minha_rotina: agentes/empresa/pops + secao entregas (nada de episodios/financeiro)
assert.ok(mcp.includes("lerParcial(['agentes', 'empresa', 'pops'], ['entregas'])"));
// agenda_reunioes: so o dataset empresa
assert.ok(mcp.includes("lerParcial(['empresa'])"));
// lerParcial importado (senao quebra em producao)
assert.ok(/lerParcial[^}]*\} = require\('\.\/_lib'\)/.test(mcp));
console.log('mcp-leitura-leve OK');

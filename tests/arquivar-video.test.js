// abacaxy_arquivar_video (id1): arquivar duplicado sem apagar, com motivo, reversível.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { validarArquivar, cartaoAtivo } = require('../api/mcp.js');

// Arquivar é o padrão; desarquivar só com arquivado=false explícito.
assert.deepStrictEqual(
  validarArquivar({ video_id: 'dobra-compilacao-7-livros-dinheiro', motivo: 'duplicado da v2 aprovada', agente_id: 'desenvolvedor-abacaxy' }),
  { video_id: 'dobra-compilacao-7-livros-dinheiro', arquivado: true, motivo: 'duplicado da v2 aprovada', ator: 'desenvolvedor-abacaxy' });
assert.strictEqual(validarArquivar({ video_id: 'x', arquivado: false, motivo: 'voltou a ser a versão válida', agente_id: 'a' }).arquivado, false);

// Recusas: sem vídeo, sem agente, motivo curto/ausente (nunca arquivar em silêncio).
assert.throws(() => validarArquivar({ motivo: 'motivo comprido o bastante', agente_id: 'a' }), /video_id/);
assert.throws(() => validarArquivar({ video_id: 'x', motivo: 'motivo comprido o bastante' }), /agente_id/);
assert.throws(() => validarArquivar({ video_id: 'x', motivo: 'dup', agente_id: 'a' }), /motivo obrigatório/);
assert.throws(() => validarArquivar({ video_id: 'x', agente_id: 'a' }), /motivo obrigatório/);

// Filtro das leituras: arquivado sai, ativo e legado sem o campo ficam.
assert.strictEqual(cartaoAtivo({ arquivado: true }), false);
assert.strictEqual(cartaoAtivo({ arquivado: false }), true);
assert.strictEqual(cartaoAtivo({}), true);
assert.strictEqual(cartaoAtivo(null), true);

// Ferramenta + filtros expostos; migration 058 audita e não apaga.
const mcp = fs.readFileSync(path.join(__dirname, '..', 'api/mcp.js'), 'utf8');
assert.ok(mcp.includes("name: 'abacaxy_arquivar_video'"));
assert.ok(mcp.includes("rpc('abacaxi_video_arquivar'"));
assert.ok(mcp.includes('migration 058 pendente'));
assert.ok(mcp.includes('incluir_arquivados'));
assert.ok(mcp.includes('total_arquivados'));
assert.ok(mcp.includes('.filter(cartaoAtivo)'));
const mig = fs.readFileSync(path.join(__dirname, '..', 'supabase/migrations/20261222000058_arquivar_cartao.sql'), 'utf8');
assert.ok(mig.includes('abacaxi_video_arquivar'));
assert.ok(mig.includes('video_eventos'));
assert.ok(!/delete\s+from/i.test(mig));
const prod = fs.readFileSync(path.join(__dirname, '..', 'assets/js/pages/producao.js'), 'utf8');
assert.ok(prod.includes('if (ep.arquivado) return false;'));

console.log('arquivar-video OK');

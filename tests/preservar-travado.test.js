// registrar_etapa preserva travado (pendência 18/12 17:50) + título de aprovado sem regredir.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const mig = fs.readFileSync(path.join(__dirname, '..', 'supabase/migrations/20261220000053_preservar_travado_registrar_etapa.sql'), 'utf8');

// Patch sobre a função viva, idempotente, com guarda de substituição incompleta.
assert.ok(mig.includes("pg_get_functiondef('public.abacaxi_video_producao(text,jsonb)'"));
assert.ok(mig.includes('trava já preservada, nada a fazer'));
assert.ok(mig.includes('substituição incompleta'));
// Remove exatamente a linha que limpava a trava no status pronto...
assert.ok(mig.includes("if v_status = 'pronto' and coalesce((v_ep->>'travado')::boolean, false)"));
// ...e deixa no lugar a regra escrita; destravar segue explícito via add_video.
assert.ok(mig.includes('registrar etapa pronta NÃO destrava'));
assert.ok(mig.includes('abacaxy_add_video com travado=false'));
// A migration não cria caminho novo de destravar nem apaga dado.
assert.ok(!/delete\s+from/i.test(mig));

// MCP ensina as duas regras (trava preservada; título de aprovado sem etapa/fase).
const mcp = fs.readFileSync(path.join(__dirname, '..', 'api/mcp.js'), 'utf8');
assert.ok(mcp.includes('Registrar etapa NÃO destrava o cartão'));
assert.ok(mcp.includes('para corrigir o título de um cartão aprovado, mande só id + titulo, SEM etapa/fase'));

console.log('preservar-travado OK');

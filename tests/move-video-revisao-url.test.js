// Pendência 22/12 22:45: move fase=no_ar com url_publica + video_revisao_url
// retornava ok:true e descartava video_revisao_url (Durma ep106 seguia com o
// link do vídeo excluído). A migration 060 grava os dois campos em no_ar.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const mig = fs.readFileSync(path.join(__dirname, '..', 'supabase/migrations/20261222000060_move_no_ar_video_revisao_url.sql'), 'utf8');

// Patch sobre a função viva, idempotente, dependência da 054 declarada.
assert.ok(mig.includes("pg_get_functiondef('public.abacaxi_video_fase(text,jsonb)'"));
assert.ok(mig.includes("position('video_revisao_url de vídeo publicado precisa ser https' in d) > 0"), 'idempotente');
assert.ok(mig.includes('migration 054 (troca de URL na mesma etapa) precisa ser aplicada antes da 060'));
assert.ok(mig.includes('substituição incompleta'));
// O ramo publicado grava video_revisao_url além de url_publica, cada um https.
assert.ok(mig.includes("jsonb_build_object('video_revisao_url', p_payload->>'video_revisao_url')"));
assert.ok(mig.includes("jsonb_build_object('url_publica', p_payload->>'url_publica')"));
assert.ok(mig.includes('exige a nova url_publica e/ou video_revisao_url (https)'), 'pelo menos um dos dois');
assert.ok(!/drop table|delete from|truncate/i.test(mig), 'migration não apaga dado');

// MCP: descrição do move ensina a troca dos dois campos e o atalho de campo.
const mcp = fs.readFileSync(path.join(__dirname, '..', 'api/mcp.js'), 'utf8');
assert.ok(mcp.includes('url_publica e/ou video_revisao_url de vídeo já no_ar'));
assert.ok(mcp.includes('só corrigir o campo sem mover'));

console.log('move-video-revisao-url OK');

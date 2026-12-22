// Devolução de agendado + URL do vídeo agendado (pendências 19/12 22:00 e 20/12 00:50).
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const mig = fs.readFileSync(path.join(__dirname, '..', 'supabase/migrations/20261220000052_devolucao_agendado_url.sql'), 'utf8');

// Patch sobre a função viva, idempotente e com guarda de substituição incompleta.
assert.ok(mig.includes("pg_get_functiondef('public.abacaxi_video_etapa(text,jsonb)'"));
assert.ok(mig.includes("position('v_devolver' in d) > 0"), 'idempotente: já aplicado = nada a fazer');
assert.ok(mig.includes('substituição incompleta'));

// Devolução: só de Agendado (10) para Revisão (8) ou Aprovado (9), nota obrigatória.
assert.ok(mig.includes('v_de = 10 and v_para in (8, 9)'));
assert.ok(mig.includes('devolver um vídeo agendado exige uma nota'));
assert.ok(mig.includes("v_acao := 'devolver'"));
// Limpa agendado_para; para Revisão registra ajuste (histórico preserva a aprovação).
assert.ok(mig.includes("jsonb_build_object('agendado_para', null)"));
assert.ok(mig.includes("'status','ajuste'"));
// Publicado segue intocável por agente: o bloqueio original permanece no patch.
assert.ok(mig.includes('agente não pode tirar um vídeo aprovado/publicado do fluxo'));
// Devolução não vira notificação de aprovação/ajuste (ação própria, fora do gancho da 040).
assert.ok(!mig.includes('caxy_notificar'));

// URL do agendado: grava em video_revisao_url (não finge publicação em url_publica), https exigido.
assert.ok(mig.includes("jsonb_build_object('video_revisao_url', coalesce(p_payload->>'video_revisao_url', p_payload->>'url_publica'))"));
assert.ok(mig.includes('URL do vídeo agendado precisa ser https'));
assert.ok(!/jsonb_build_object\('url_publica'/.test(mig), 'agendar não grava url_publica');

// MCP: schema aceita video_revisao_url no move e a descrição ensina devolução + URL.
const mcp = fs.readFileSync(path.join(__dirname, '..', 'api/mcp.js'), 'utf8');
assert.ok(mcp.includes("video_revisao_url: { type: 'string', description: 'link https do vídeo agendado"));
assert.ok(mcp.includes('DEVOLUÇÃO: vídeo desagendado no Studio volta de agendado para revisao'));
assert.ok(mcp.includes('publicado não volta por agente'));

console.log('devolucao-agendado OK');

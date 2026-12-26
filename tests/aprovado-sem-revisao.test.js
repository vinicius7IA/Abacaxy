// Aprovado sem revisão (id2) + troca de URL/data na mesma etapa (15/12 18:30).
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const mig = fs.readFileSync(path.join(__dirname, '..', 'supabase/migrations/20261220000054_aprovado_sem_revisao_troca_url.sql'), 'utf8');

// Patch sobre as funções vivas, idempotente, com guarda e dependência da 052 declarada.
assert.ok(mig.includes("pg_get_functiondef('public.abacaxi_video_etapa(text,jsonb)'"));
assert.ok(mig.includes("pg_get_functiondef('public.abacaxi_video_fase(text,jsonb)'"));
assert.ok(mig.includes("position('aprovado sem revisão registrada' in d) > 0"), 'idempotente etapa');
assert.ok(mig.includes("position('trocar_url_publica' in d) > 0"), 'idempotente fase');
assert.ok(mig.includes('migration 052 (devolução) precisa ser aplicada antes da 054'));
assert.ok(mig.includes('substituição incompleta'));

// Id2: só aprovado (9) SEM revisão volta p/ Revisão (8), com nota; reusa devolução da 052.
assert.ok(mig.includes("v_de = 9 and v_para = 8 and coalesce(v_ep->>'revisao', '') = ''"));
assert.ok(mig.includes('devolver aprovado sem revisão registrada para Revisão exige uma nota'));
assert.ok(mig.includes("v_acao := 'devolver'; v_devolver := true;"));
// Aprovado COM revisão não ganha caminho novo: nenhum branch 9->8 sem a condição de revisao null.
assert.ok(!/v_de = 9 and v_para = 8 then/.test(mig), 'sem devolução genérica de aprovado');
// Nenhuma aprovação inventada nem notificação nova.
assert.ok(!mig.includes('caxy_notificar'));
assert.ok(!mig.includes("'status','aprovado'"));

// Mesma etapa: no_ar troca url_publica https; agendado reagenda e grava video_revisao_url.
assert.ok(mig.includes('v_de = v_et and v_et in (10, 11)'));
assert.ok(mig.includes('trocar url_publica de vídeo publicado exige a nova url_publica (https)'));
assert.ok(mig.includes("jsonb_build_object('url_publica', p_payload->>'url_publica'"));
assert.ok(mig.includes("'reagendar'"));
assert.ok(mig.includes('agendado_para inválido'));
assert.ok(mig.includes('trocar URL/data de vídeo já agendado/publicado exige uma nota'));
// Auditoria nas duas tabelas, como o resto do fluxo.
assert.ok(mig.includes('insert into public.video_eventos'));
assert.ok(mig.includes('insert into public.atividades'));

// MCP: descrição do move ensina os dois caminhos.
const mcp = fs.readFileSync(path.join(__dirname, '..', 'api/mcp.js'), 'utf8');
assert.ok(mcp.includes('aprovado SEM revisão registrada volta para revisao'));
assert.ok(mcp.includes('url_publica e/ou video_revisao_url de vídeo já no_ar'));

console.log('aprovado-sem-revisao OK');

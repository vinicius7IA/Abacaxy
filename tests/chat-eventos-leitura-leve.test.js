// Chat do painel e renovacao WebSub nao podem custar a leitura geral (raiz do 57014):
// cada ferramenta pede so os datasets/secoes que usa, via lerParcial (fallback sem a
// migration 057). Sem rede: confere a fonte, como o teste do sync.
const assert = require('assert'); const fs = require('fs'); const path = require('path');
const chat = fs.readFileSync(path.join(__dirname, '../api/chat.js'), 'utf8');
const eventos = fs.readFileSync(path.join(__dirname, '../api/eventos.js'), 'utf8');
assert.ok(!chat.includes("rpc('abacaxi_read'"), 'chat sem leitura geral direta');
assert.ok(!eventos.includes("rpc('abacaxi_read'"), 'eventos sem leitura geral direta');
// ver_resumo: canais/metricas/episodios/metas/meta + atividades (nada de financeiro/chat/tarefas)
assert.ok(chat.includes("lerParcial(['canais', 'metricas', 'episodios', 'metas', 'meta'], ['atividades'])"));
// ver_time: empresa/agentes + tarefas
assert.ok(chat.includes("lerParcial(['empresa', 'agentes'], ['tarefas'])"));
// ver_dados: so o conjunto pedido; listar_videos: so episodios; ver_financeiro: so a secao
assert.ok(chat.includes('lerParcial([a.conjunto])'));
assert.ok(chat.includes("lerParcial(['episodios'])"));
assert.ok(chat.includes("lerParcial([], ['financeiro'])"));
// renovacao WebSub: so o dataset canais p/ montar o mapa de channel_id
assert.ok(eventos.includes("lerParcial(['canais'])"));
// lerParcial importado nos dois (senao quebra em producao)
assert.ok(/lerParcial[^}]*\} = require\('\.\/_lib'\)/.test(chat));
assert.ok(/lerParcial[^}]*\} = require\('\.\/_lib'\)/.test(eventos));
console.log('chat-eventos-leitura-leve OK');

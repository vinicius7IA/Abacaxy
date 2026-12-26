// Pendência capa_url de topo null: cartões antigos têm a capa só na entrega
// da etapa (producao.capa.url) e a thumbnail só em producao.thumbnail.url.
// Lista/fila MCP já faziam fallback da capa; get_video, thumb e o front não.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ler = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

const mcp = ler('api/mcp.js');
assert.ok(mcp.includes('const thumbUrl = (e) => e.thumb_url || (e.producao && e.producao.thumbnail && e.producao.thumbnail.url) || null;'), 'thumbUrl com fallback da entrega');
assert.ok(!mcp.includes('thumb_url: e.thumb_url || null'), 'nenhuma leitura MCP devolve thumb de topo crua');
assert.ok(mcp.includes('Object.assign({}, e, { capa_url: capaUrl(e), thumb_url: thumbUrl(e), tags: tagsDe(e) })'), 'get_video devolve capa/thumb com fallback e tags estruturadas');

const front = ler('assets/js/pages/producao.js');
assert.ok(front.includes('function capaLivroDe(ep)'), 'front tem capaLivroDe');
assert.ok(front.includes('function thumbDe(ep)'), 'front tem thumbDe');
assert.ok(front.includes('if (capaLivroDe(ep)) badges +='), 'badge capa usa fallback');
assert.ok(front.includes('var capa = capaLivroDe(ep), thumb = thumbDe(ep)'), 'seção de mídia usa fallback');
assert.ok(!front.includes('var capa = ep.capa_url'), 'seção de mídia não lê capa crua');

console.log('capa-thumb-fallback OK');

// Pendência 11/12: tags não existiam estruturadas no cartão (só no texto da
// descrição) e get_video não expunha. validarTags impõe o limite real do
// YouTube (500 caracteres somados) e limpa duplicadas/espaços sem inventar tag.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { validarTags } = require('../api/mcp.js');

assert.strictEqual(validarTags(null), null, 'sem tags = não mexe no cartão');
assert.strictEqual(validarTags(undefined), null, 'undefined = não mexe');
assert.deepStrictEqual(validarTags([]), [], '[] limpa de propósito');
assert.deepStrictEqual(
  validarTags(['  hábitos   atômicos ', 'Resumo de Livro', 'resumo de livro', '', '  ']),
  ['hábitos atômicos', 'Resumo de Livro'],
  'trim + espaços colapsados + duplicada (caixa) fora + vazia fora');
assert.throws(() => validarTags('hábitos'), /array de textos/, 'texto solto recusado');
assert.throws(() => validarTags(['x'.repeat(101)]), /100 caracteres/, 'tag gigante recusada');
assert.throws(() => validarTags(Array.from({ length: 30 }, (_, i) => 'tag-numero-' + i + '-bem-longa-mesmo')),
  /limite do YouTube é 500/, 'soma acima de 500 recusada');
// Cheia até perto do limite passa (regra 16/12: encher as tags).
const cheias = validarTags(Array.from({ length: 19 }, (_, i) => 'tema relevante numero ' + i));
assert.ok(cheias.join(', ').length <= 500 && cheias.length === 19, 'tags cheias dentro do limite passam');

// A migration só acrescenta 'tags' à lista de permitidos, com guarda idempotente.
const mig = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20261222000059_tags_estruturadas.sql'), 'utf8');
assert.ok(mig.includes("'afiliado','etapa_sub','tags']"), 'migration acrescenta tags aos permitidos');
assert.ok(!/drop table|delete from|truncate/i.test(mig), 'migration não apaga dado');

console.log('tags-estruturadas OK');

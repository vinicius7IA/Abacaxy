// Nenhum fetch do servidor segue redirect sozinho. As chamadas de api/ vao
// p/ provedor fixo (Supabase, Google, Instagram, Shopee, InfinitePay, Brevo/
// Resend, hub WebSub, modelo) carregando chave/segredo em header ou corpo
// (x-api-key, api-key, client_secret, refresh_token, p_key): se a resposta
// redirecionar, o fetch comum reenvia corpo e headers customizados p/ o
// destino novo sem conferir. Provedor legitimo nao redireciona essas rotas;
// 3xx vira erro tratado (!r.ok) em todos os chamadores. Os dois downloads
// que precisam seguir redirect (baixarPublico, sync do YouTube) conferem o
// destino salto a salto, tambem com redirect manual.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const pastas = ['api', 'scripts'];
let total = 0;
const seguindo = [];
for (const pasta of pastas) {
  for (const nome of fs.readdirSync(path.join(__dirname, '..', pasta))) {
    if (!nome.endsWith('.js')) continue;
    const fonte = fs.readFileSync(path.join(__dirname, '..', pasta, nome), 'utf8');
    assert.ok(!/redirect\s*:\s*['"]follow['"]/.test(fonte), pasta + '/' + nome + ' sem redirect follow');
    const posicoes = [...fonte.matchAll(/\bfetch(?:Impl)?\(/g)].map((m) => m.index);
    posicoes.forEach((pos, i) => {
      total++;
      const fim = i + 1 < posicoes.length ? posicoes[i + 1] : fonte.length;
      const trecho = fonte.slice(pos, Math.min(fim, pos + 1200));
      if (!/redirect\s*:\s*['"]manual['"]/.test(trecho)) {
        const linha = fonte.slice(0, pos).split('\n').length;
        seguindo.push(pasta + '/' + nome + ':' + linha);
      }
    });
  }
}
assert.ok(total >= 20, 'auditoria achou as chamadas fetch: ' + total);
assert.deepStrictEqual(seguindo, [], 'fetch seguindo redirect: ' + seguindo.join(', '));
console.log('fetch-redirect-manual OK (' + total + ' chamadas com redirect manual)');

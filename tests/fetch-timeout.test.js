// Toda chamada fetch de api/ e scripts/ tem timeout (signal): sem ele, um
// provedor travado (Supabase, Google, Instagram, Storage) segura a funcao ate
// o maxDuration — no OAuth o cliente fica pendurado no redirect e no RPC a
// janela de retry de 24 s nunca vale. Auditoria estatica: cada fetch( precisa
// declarar signal antes do proximo fetch( do mesmo arquivo.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const pastas = ['api', 'scripts'];
let total = 0;
const semTimeout = [];
for (const pasta of pastas) {
  for (const nome of fs.readdirSync(path.join(__dirname, '..', pasta))) {
    if (!nome.endsWith('.js')) continue;
    const fonte = fs.readFileSync(path.join(__dirname, '..', pasta, nome), 'utf8');
    const posicoes = [...fonte.matchAll(/\bfetch(?:Impl)?\(/g)].map((m) => m.index);
    posicoes.forEach((pos, i) => {
      total++;
      const fim = i + 1 < posicoes.length ? posicoes[i + 1] : fonte.length;
      const trecho = fonte.slice(pos, Math.min(fim, pos + 1200));
      if (!/\bsignal\s*:/.test(trecho)) {
        const linha = fonte.slice(0, pos).split('\n').length;
        semTimeout.push(pasta + '/' + nome + ':' + linha);
      }
    });
  }
}
assert.ok(total >= 20, 'auditoria achou as chamadas fetch: ' + total);
assert.deepStrictEqual(semTimeout, [], 'fetch sem timeout: ' + semTimeout.join(', '));
console.log('fetch-timeout OK (' + total + ' chamadas com signal)');

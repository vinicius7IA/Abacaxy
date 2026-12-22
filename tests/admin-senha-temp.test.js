// Admin: senha temporária individual tem caminho na tela (lacuna 4).
// Sem isso, liberar o e-mail não basta (compartilhada desligada) e redefinir
// gerava uma temporária que a tela descartava sem mostrar.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const admin = fs.readFileSync(path.join(__dirname, '..', 'assets/js/pages/admin.js'), 'utf8');
const acao = fs.readFileSync(path.join(__dirname, '..', 'api/acao.js'), 'utf8');

assert.ok(admin.includes('data-senha-temp'), 'botão de senha temporária p/ quem ainda não entrou');
assert.ok(admin.includes("acao: 'admin_senha_temp'"), 'tela chama admin_senha_temp');
assert.ok(admin.includes("acao: 'admin_redefinir'"), 'tela chama admin_redefinir');
assert.ok(admin.includes('j.senha_temporaria') && admin.includes('prompt('), 'temporária é mostrada uma vez, copiável');
assert.ok(!admin.includes('senha inicial do grupo'), 'copy não promete mais a senha compartilhada');
assert.ok(acao.includes("b.acao === 'admin_senha_temp'") && acao.includes('senha_temporaria: temporaria'), 'servidor devolve a temporária uma vez');
console.log('admin-senha-temp OK');

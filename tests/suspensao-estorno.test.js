// Suspensão em estorno/contestação + remover comprador (migration 050, lacunas 2/3).
// Sem banco aqui: o mapeamento do webhook é puro e o SQL é conferido por leitura
// (a prova no banco real só existe depois que o Vinícius aplicar a migration).
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { statusDoEvento } = require('../api/_pagamento');

assert.strictEqual(statusDoEvento('refunded'), 'estornado');
assert.strictEqual(statusDoEvento('chargeback'), 'contestado');
assert.strictEqual(statusDoEvento('contested'), 'contestado');
assert.strictEqual(statusDoEvento('canceled'), 'cancelado');
assert.strictEqual(statusDoEvento('payment_failed'), 'falhou');
assert.strictEqual(statusDoEvento('paid'), null); // pago nunca vira suspensão
assert.strictEqual(statusDoEvento('desconhecido'), null);

const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase/migrations/20261220000050_suspensao_estorno.sql'), 'utf8');
// Colunas reversíveis, sem apagar dado.
assert.match(sql, /cliente_compradores add column if not exists suspenso_em/);
assert.match(sql, /cliente_empresas add column if not exists suspensa_em/);
assert.doesNotMatch(sql, /delete from public\.cliente_(compradores|usuarios|empresas)/);
// Só estorno/contestação de pedido que estava pago suspende, e outro pago sustenta.
assert.match(sql, /status' in \('estornado','contestado'\) and v_antes in \('pago','estornado','contestado'\)/);
assert.match(sql, /not exists \(select 1 from public\.pedidos p where p\.email = v_email and p\.status = 'pago'\)/);
// Enforcement: login, cadastro/código, senha temporária e 1º acesso barrados.
assert.match(sql, /abacaxi_cli_conta_buscar[\s\S]*?e\.suspensa_em is null/);
assert.match(sql, /abacaxi_cli_cadastro_status[\s\S]*?suspenso_em is null/);
assert.match(sql, /abacaxi_cli_senha_temp_buscar[\s\S]*?c\.suspenso_em is null/);
assert.match(sql, /abacaxi_cli_primeiro_acesso[\s\S]*?suspenso_em is null/);
// Remover suspende; liberar e compra nova reativam.
assert.match(sql, /op = 'remover'[\s\S]*?removido_pelo_dono/);
assert.match(sql, /op = 'liberar'[\s\S]*?suspenso_em = null/);
assert.match(sql, /abacaxi_pedido_pago[\s\S]*?suspenso_em = null/);
console.log('suspensao-estorno OK');

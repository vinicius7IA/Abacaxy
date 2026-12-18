// Lacuna 10 (backup): o script recusa sem URL, nao imprime segredo e gera
// dump+checksum com pg_dump falso no PATH (sem banco real).
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert');

const script = path.join(__dirname, '..', 'scripts', 'backup-supabase.sh');

// 1) Sem SUPABASE_DB_URL: recusa com codigo 2 e nao cria nada.
let r = spawnSync('bash', [script], { env: { ...process.env, SUPABASE_DB_URL: '' }, encoding: 'utf8' });
assert.strictEqual(r.status, 2, 'sem URL deve recusar');
assert.match(r.stderr, /SUPABASE_DB_URL/);

// 2) Com pg_dump falso: gera .dump + .sha256 e nao vaza a senha na saida.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'abacaxy-backup-'));
const bin = path.join(tmp, 'bin'); fs.mkdirSync(bin);
fs.writeFileSync(path.join(bin, 'pg_dump'),
  '#!/usr/bin/env bash\nfor a in "$@"; do case "$a" in --file=*) printf "DUMP-FALSO" > "${a#--file=}";; esac; done\n',
  { mode: 0o755 });
const destino = path.join(tmp, 'backups');
const segredo = 'senha-super-secreta-123';
r = spawnSync('bash', [script, destino], {
  env: { ...process.env, PATH: bin + ':' + process.env.PATH,
         SUPABASE_DB_URL: `postgresql://user:${segredo}@host:5432/db` },
  encoding: 'utf8',
});
assert.strictEqual(r.status, 0, r.stderr);
assert.ok(!r.stdout.includes(segredo) && !r.stderr.includes(segredo), 'segredo nao pode aparecer');
const arquivos = fs.readdirSync(destino);
assert.ok(arquivos.some(f => /^abacaxy-\d{8}T\d{6}Z\.dump$/.test(f)), arquivos.join(','));
assert.ok(arquivos.some(f => f.endsWith('.dump.sha256')), 'checksum ao lado do dump');

console.log('backup-supabase.test.js OK');

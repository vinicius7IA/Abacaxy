# Backup do Supabase (lacuna 10)

O plano free do Supabase nao tem backup restauravel. Ate existir plano pago
com PITR, o backup e este script, rodado fora da Vercel (maquina do dono ou
cron com a connection string em segredo do ambiente):

    SUPABASE_DB_URL='postgresql://...' scripts/backup-supabase.sh backups/

- A connection string vem do painel do Supabase (Database > Connection
  string, modo session/pooler) e fica SO em variavel de ambiente/segredo.
  Nunca em chat, nunca no repo, nunca como argumento de linha de comando.
- Saida: `backups/abacaxy-<UTC>.dump` (pg_dump custom) + `.sha256`.
- Guardar fora da maquina que gera (ex.: Proton Drive do Caxy), rotacao
  sugerida: diarios por 14 dias, semanais por 8 semanas.

## Restauracao testada (obrigatoria, nao opcional)

1. `pg_restore --list backups/abacaxy-<UTC>.dump | head` — o dump abre.
2. Num Postgres descartavel: `createdb abacaxy_restore_teste` e
   `pg_restore -d abacaxy_restore_teste backups/abacaxy-<UTC>.dump`.
3. Conferir contagens de tabelas-chave (episodios, cliente_empresas,
   cliente_compradores) contra o painel.
4. Registrar data + resultado aqui. Backup sem restauracao testada nao conta.

## Registro de testes de restauracao

- (pendente) primeira execucao real depende da connection string do
  Vinicius no ambiente — passo fisico dele, sem mandar a senha em chat.

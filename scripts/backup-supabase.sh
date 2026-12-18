#!/usr/bin/env bash
# Backup do banco Supabase do Abacaxy (lacuna 10 / Semana 1).
# Uso: SUPABASE_DB_URL='postgresql://...' scripts/backup-supabase.sh [pasta-destino]
# A URL vem SO de variavel de ambiente (nunca de argumento, nunca impressa).
# Gera dump custom do pg_dump + .sha256 ao lado. Restauracao testada:
#   pg_restore --list <arquivo.dump>            # lista o conteudo sem restaurar
#   createdb abacaxy_restore_teste && pg_restore -d abacaxy_restore_teste <arquivo.dump>
set -euo pipefail

if [ -z "${SUPABASE_DB_URL:-}" ]; then
  echo "ERRO: defina SUPABASE_DB_URL no ambiente (connection string do Supabase, pooler/session)." >&2
  exit 2
fi
command -v pg_dump >/dev/null || { echo "ERRO: pg_dump nao encontrado no PATH." >&2; exit 2; }

DESTINO="${1:-backups}"
mkdir -p "$DESTINO"
CARIMBO="$(date -u +%Y%m%dT%H%M%SZ)"
ARQUIVO="$DESTINO/abacaxy-$CARIMBO.dump"
TMP="$ARQUIVO.tmp"

# --format=custom: restauravel com pg_restore, comprimido, seletivo por tabela.
# Sem --no-owner/--no-privileges de proposito: o dump guarda o estado real.
pg_dump --format=custom --file="$TMP" "$SUPABASE_DB_URL"
mv "$TMP" "$ARQUIVO"

if command -v sha256sum >/dev/null; then
  (cd "$DESTINO" && sha256sum "$(basename "$ARQUIVO")" > "$(basename "$ARQUIVO").sha256")
elif command -v shasum >/dev/null; then
  (cd "$DESTINO" && shasum -a 256 "$(basename "$ARQUIVO")" > "$(basename "$ARQUIVO").sha256")
fi

echo "Backup pronto: $ARQUIVO ($(wc -c < "$ARQUIVO") bytes)"
echo "Confira a restauracao (sem tocar no banco): pg_restore --list $ARQUIVO | head"

#!/usr/bin/env bash
# Vuelve la base a una copia:  infra/restaurar.sh <archivo.dump>
#
# No borra nada: la base que habia queda al lado, con la fecha en el nombre.
# Mientras dura, el sistema no responde.

set -euo pipefail

ARCHIVO="${1:?uso: infra/restaurar.sh <archivo.dump>}"
CONTENEDOR="${PRODUCCION_POSTGRES:-produccion-postgres-1}"
BASE="${PRODUCCION_BASE:-produccion}"
USUARIO="${PRODUCCION_USUARIO:-produccion}"
NUEVA="${BASE}_nueva"
ANTERIOR="${BASE}_antes_$(date +%Y%m%d_%H%M%S)"

en_postgres() { docker exec -i "$CONTENEDOR" "$@"; }
sql() { en_postgres psql -v ON_ERROR_STOP=1 -XAtq -U "$USUARIO" -d postgres -c "$1"; }

# Primero se restaura al lado: si la copia esta danada, la base en uso ni se toca.
trap 'sql "DROP DATABASE IF EXISTS $NUEVA WITH (FORCE)"' EXIT
sql "DROP DATABASE IF EXISTS $NUEVA WITH (FORCE)"
sql "CREATE DATABASE $NUEVA"
en_postgres pg_restore --exit-on-error --no-owner -U "$USUARIO" -d "$NUEVA" < "$ARCHIVO"

# Se cierra la entrada antes de echar a nadie: si no, la API vuelve a entrar y el cambio de nombre falla.
trap 'sql "ALTER DATABASE $BASE ALLOW_CONNECTIONS true"' EXIT
sql "ALTER DATABASE $BASE ALLOW_CONNECTIONS false"
sql "SELECT count(pg_terminate_backend(pid)) FROM pg_stat_activity WHERE datname = '$BASE'" > /dev/null
# Los dos nombres cambian juntos o no cambia ninguno.
sql "ALTER DATABASE $BASE RENAME TO $ANTERIOR; ALTER DATABASE $NUEVA RENAME TO $BASE"
trap - EXIT
sql "ALTER DATABASE $ANTERIOR ALLOW_CONNECTIONS true"
echo "restaurada $ARCHIVO. Lo que habia quedo en la base $ANTERIOR"

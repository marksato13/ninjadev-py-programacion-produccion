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
API="${PRODUCCION_API:-produccion-backend}"
NUEVA="${BASE}_nueva"
ANTERIOR="${BASE}_antes_$(date +%Y%m%d_%H%M%S)"

en_postgres() { docker exec -i "$CONTENEDOR" "$@"; }
sql() { en_postgres psql -v ON_ERROR_STOP=1 -XAtq -U "$USUARIO" -d postgres -c "$1"; }

# Primero se restaura al lado: si la copia esta danada, la base en uso ni se toca.
trap 'sql "DROP DATABASE IF EXISTS $NUEVA WITH (FORCE)"' EXIT
sql "DROP DATABASE IF EXISTS $NUEVA WITH (FORCE)"
sql "CREATE DATABASE $NUEVA"
en_postgres pg_restore --exit-on-error --no-owner -U "$USUARIO" -d "$NUEVA" < "$ARCHIVO"

# La API se para antes y se arranca despues: al arrancar pone al dia una copia de antes de una migracion.
HAY_API=$(docker ps -q --filter "name=^$API\$")
arrancar() { [ -z "$HAY_API" ] || docker start "$API" > /dev/null; }
trap 'sql "ALTER DATABASE $BASE ALLOW_CONNECTIONS true"; arrancar' EXIT
[ -z "$HAY_API" ] || docker stop "$API" > /dev/null

# Se cierra la entrada antes de echar a nadie: si no, alguien vuelve a entrar y el cambio de nombre falla.
sql "ALTER DATABASE $BASE ALLOW_CONNECTIONS false"
sql "SELECT count(pg_terminate_backend(pid)) FROM pg_stat_activity WHERE datname = '$BASE'" > /dev/null
# Los dos nombres cambian juntos o no cambia ninguno.
sql "ALTER DATABASE $BASE RENAME TO $ANTERIOR; ALTER DATABASE $NUEVA RENAME TO $BASE"
trap arrancar EXIT
sql "ALTER DATABASE $ANTERIOR ALLOW_CONNECTIONS true"
echo "restaurada $ARCHIVO. Lo que habia quedo en la base $ANTERIOR"

trap - EXIT
arrancar
if [ -z "$HAY_API" ]; then
    echo "AVISO: no se encontro $API en marcha. Reinicia la API para que ponga al dia la base."
    exit 0
fi
for _ in $(seq 1 60); do
    if docker exec "$API" python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8030/health')" 2> /dev/null; then
        echo "la API responde"
        exit 0
    fi
    sleep 1
done
echo "ERROR: la API no arranca con esta copia. Mira: docker logs $API"
exit 1

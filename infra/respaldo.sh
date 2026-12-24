#!/usr/bin/env bash
# Copia de la base en un archivo, comprobada, y borrado de las viejas (RNF-02).
#
#   infra/respaldo.sh                copia en $PRODUCCION_RESPALDOS
#   infra/respaldo.sh --probar       ademas la restaura en una base aparte y compara cada tabla
#
# Las copias quedan en la misma maquina: protegen de un error, no de perder el
# servidor. Llevarlas a otro sitio es una decision pendiente.

set -euo pipefail

DESTINO="${PRODUCCION_RESPALDOS:-/opt/produccion-respaldos}"
DIAS="${PRODUCCION_RESPALDOS_DIAS:-30}"
CONTENEDOR="${PRODUCCION_POSTGRES:-produccion-postgres-1}"
BASE="${PRODUCCION_BASE:-produccion}"
USUARIO="${PRODUCCION_USUARIO:-produccion}"
PRUEBA="restauracion_de_prueba"

en_postgres() { docker exec -i "$CONTENEDOR" "$@"; }
sql() { en_postgres psql -v ON_ERROR_STOP=1 -XAtq -U "$USUARIO" -d "$1" -c "$2"; }

umask 077
mkdir -p "$DESTINO"
ARCHIVO="$DESTINO/$BASE-$(date +%Y%m%d-%H%M%S).dump"

# Se escribe con otro nombre: si algo falla a mitad no queda una copia que parece buena.
trap 'rm -f "$ARCHIVO.parcial"' EXIT
en_postgres pg_dump -Fc -U "$USUARIO" -d "$BASE" > "$ARCHIVO.parcial"
en_postgres pg_restore --list < "$ARCHIVO.parcial" > /dev/null
mv "$ARCHIVO.parcial" "$ARCHIVO"
echo "copia guardada: $ARCHIVO ($(du -h "$ARCHIVO" | cut -f1))"

# Solo se borran copias viejas cuando ya hay una nueva y buena.
find "$DESTINO" -maxdepth 1 -name "$BASE-*.dump" -mtime "+$DIAS" -print -delete

[ "${1:-}" = "--probar" ] || exit 0

contar() {
    local tabla
    for tabla in $(sql "$1" "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY 1"); do
        echo "$tabla $(sql "$1" "SELECT count(*), md5(coalesce(string_agg(t::text, '|' ORDER BY t::text), '')) FROM public.\"$tabla\" t")"
    done
}
borrar_prueba() { sql postgres "DROP DATABASE IF EXISTS $PRUEBA WITH (FORCE)"; }

trap 'rm -f "$ARCHIVO.parcial"; borrar_prueba' EXIT
borrar_prueba
sql postgres "CREATE DATABASE $PRUEBA"
en_postgres pg_restore --exit-on-error --no-owner -U "$USUARIO" -d "$PRUEBA" < "$ARCHIVO"
RESTAURADA=$(contar "$PRUEBA")
[ -n "$RESTAURADA" ] || { echo "ERROR: la copia no tiene tablas"; exit 1; }
if [ "$RESTAURADA" = "$(contar "$BASE")" ]; then
    echo "restauracion probada: $(echo "$RESTAURADA" | wc -l) tablas identicas"
else
    echo "ERROR: la copia restaurada no coincide con la base. Si alguien guardo algo en estos segundos, repite."
    exit 1
fi

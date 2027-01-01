#!/usr/bin/env bash
# Despliegue continuo: lo que entra en la rama que sigue esta maquina, sube.
#
# Lo lanza un temporizador de systemd cada cinco minutos. Mira si la rama
# avanzo; si no, termina en un segundo sin decir nada.
#
# POR QUE TIRA Y NO LE EMPUJAN
#
# La alternativa es que GitHub Actions entre por SSH. Eso obliga a guardar
# una clave privada en los secretos del repositorio y a abrir SSH a los
# rangos de GitHub. Tirando desde aqui no hace falta ninguna de las dos: la
# maquina solo necesita salida a internet, y su clave de despliegue es de
# solo lectura.
#
# QUE RAMA
#
# `develop` si no se dice otra. La maquina publicada sigue `main`: se fija con
# PRODUCCION_RAMA en /etc/produccion-despliegue.env.
#
# LO QUE LO HACE SEGURO
#
# Si la version nueva no levanta, VUELVE A LA ANTERIOR. Un despliegue
# continuo que deja el entorno caido es peor que no tenerlo.
#
# Y vuelve tambien la base. Una version que trae migraciones la deja como la
# anterior no la entiende, y entonces la anterior tampoco arranca. Por eso se
# copia antes de migrar y, si hay que volver, se restaura esa copia. Lo que se
# guardo entretanto no se pierde: queda en una base aparte (restaurar.sh).

set -euo pipefail

DESTINO="${PRODUCCION_DESTINO:-/opt/produccion}"
RAMA="${PRODUCCION_RAMA:-develop}"
# --env-file es obligatorio: compose busca el .env junto al archivo que se le
# pasa (infra/), no en el directorio desde el que se invoca, y el nuestro esta
# en la raiz junto a .env.example.
COMPOSE="docker compose -p produccion --env-file .env -f infra/docker-compose.prod.yml"
ESPERA_SEGUNDOS="${PRODUCCION_ESPERA:-180}"
# Propia, porque las copias diarias las hace root y este guion no lo es.
COPIAS="${PRODUCCION_COPIAS:-$HOME/produccion-antes-de-migrar}"
FALLIDA="$COPIAS/version-fallida"

cd "$DESTINO"

registro() { echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*"; }

# ------------------------------------------------------- hay algo nuevo?

git fetch --quiet --prune origin "$RAMA"

# Deja a la vista que hay desplegado. Sin esto, comprobar si un cambio llego
# obliga a entrar por SSH; con esto se ve abriendo la pagina.
anotar_version() {
    printf '{"commit":"%s","rama":"%s","fecha":"%s"}\n' \
        "${1:0:7}" "$RAMA" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
        > "$DESTINO/infra/portada/version.json" 2>/dev/null || true
}

ACTUAL=$(git rev-parse HEAD)
NUEVO=$(git rev-parse "origin/$RAMA")

if [ "$ACTUAL" = "$NUEVO" ]; then
    # Aunque no haya novedad: el marcador falta la primera vez, y queda viejo
    # si alguien avanzo la maquina a mano.
    grep -qs "\"${ACTUAL:0:7}\"" "$DESTINO/infra/portada/version.json" || anotar_version "$ACTUAL"
    exit 0
fi

# Una version que ya fallo no se intenta cada cinco minutos: cada intento corta
# el servicio. Se repite a la hora, por si fue algo pasajero. Si obligo a
# restaurar la base no se repite: espera otra version, o que se borre el archivo.
if [ "$(head -n 1 "$FALLIDA" 2>/dev/null)" = "$NUEVO" ]; then
    if grep -qx "base restaurada" "$FALLIDA" || [ -n "$(find "$FALLIDA" -mmin -60)" ]; then
        exit 0
    fi
fi

registro "$RAMA avanzo: ${ACTUAL:0:7} -> ${NUEVO:0:7}"
git --no-pager log --oneline "$ACTUAL..$NUEVO" | sed 's/^/    /'

# --------------------------------------------------- red de seguridad

# No basta con que Caddy responda. Se mira la salud de la API y de la web,
# si esta version la trae, y ademas se pide /api/health a traves de Caddy
# para probar el camino completo.
salud() {
    local servicio
    for servicio in $($COMPOSE config --services | grep -xE 'backend|frontend'); do
        [ "$(docker inspect -f '{{.State.Health.Status}}' "produccion-$servicio" 2>/dev/null)" = "healthy" ] || return 1
    done
    curl -fsS -o /dev/null --max-time 5 http://localhost/api/health 2>/dev/null
}

# El Caddyfile se monta como archivo suelto: al cambiarlo Git, el contenedor
# sigue viendo el anterior hasta que se recrea.
levantar() {
    $COMPOSE up -d --build || return 1
    git diff --quiet "$ACTUAL" "$NUEVO" -- infra/Caddyfile || $COMPOSE up -d --no-deps --force-recreate caddy
}

version_de_la_base() {
    $COMPOSE exec -T postgres psql -XAtq -U produccion -d produccion -c "SELECT version_num FROM alembic_version" < /dev/null
}

volver_atras() {
    registro "REVIRTIENDO a ${ACTUAL:0:7}"
    echo "$NUEVO" > "$FALLIDA"
    git reset --hard --quiet "$ACTUAL"
    if [ -n "$COPIA" ] && [ "$(version_de_la_base)" != "$VERSION_BASE" ]; then
        registro "la base ya estaba migrada: se restaura $COPIA"
        echo "base restaurada" >> "$FALLIDA"
        registro "${NUEVO:0:7} no se vuelve a intentar. Para forzarlo: rm $FALLIDA"
        # Paradas del todo: si la API nueva volviera a arrancar, migraria otra vez.
        $COMPOSE stop $($COMPOSE config --services | grep -xE 'backend|tareas|frontend') 2>&1 | sed 's/^/    /' || true
        PRODUCCION_API=ninguna infra/restaurar.sh "$COPIA" 2>&1 | sed 's/^/    /' || registro "CRITICO: no se pudo restaurar $COPIA"
    fi
    levantar 2>&1 | sed 's/^/    /'
    for _ in $(seq 1 24); do
        salud && { registro "revertido y de vuelta en linea"; return 0; }
        sleep 5
    done
    registro "CRITICO: ni la version nueva ni la anterior levantan."
    registro "Hace falta mirarlo a mano:"
    registro "  cd $DESTINO && $COMPOSE logs --tail 80"
    return 1
}

# ------------------------------------------------ copia antes de migrar

COPIA=""
VERSION_BASE=""
mkdir -p "$COPIAS"
if ! git diff --quiet "$ACTUAL" "$NUEVO" -- backend/alembic; then
    registro "trae migraciones: primero, una copia de la base"
    if ! VERSION_BASE=$(version_de_la_base) || ! PRODUCCION_RESPALDOS="$COPIAS" infra/respaldo.sh 2>&1 | sed 's/^/    /'; then
        registro "ERROR: sin copia no se migra. Sigue en marcha ${ACTUAL:0:7}."
        exit 1
    fi
    COPIA=$(ls -1 "$COPIAS"/*.dump | tail -n 1)
fi

# ------------------------------------------------------------ desplegar

git merge --ff-only --quiet "origin/$RAMA" || {
    registro "ERROR: no se puede avanzar sin fusionar. Hay cambios locales."
    registro "Esta maquina no debe tener cambios propios: miralo con git status."
    exit 1
}

if ! levantar 2>&1 | sed 's/^/    /'; then
    registro "la construccion fallo"
    volver_atras
    exit 1
fi

registro "esperando a que responda..."
for _ in $(seq 1 $(( ESPERA_SEGUNDOS / 5 ))); do
    if salud; then
        registro "OK: desplegado ${NUEVO:0:7}"
        anotar_version "$NUEVO"
        rm -f "$FALLIDA"
        # Las imagenes viejas llenan el disco en pocas semanas de despliegues.
        docker image prune -af --filter "until=168h" >/dev/null 2>&1 || true
        exit 0
    fi
    sleep 5
done

registro "no respondio en ${ESPERA_SEGUNDOS}s"
$COMPOSE logs --tail 40 2>&1 | sed 's/^/    /'
volver_atras
exit 1

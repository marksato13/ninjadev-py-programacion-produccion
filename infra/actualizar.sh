#!/usr/bin/env bash
# Despliegue continuo: lo que entra en develop, sube.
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
# POR QUE develop Y NO main
#
# En este repositorio `main` es «lo acordado y entregable» y avanza poco.
# Esta maquina es el entorno de trabajo, y lo que interesa ver es lo que se
# esta integrando. Cuando haya una entrega, se cambia NINJASEC_RAMA a main.
#
# LO QUE LO HACE SEGURO
#
# Si la version nueva no levanta, VUELVE A LA ANTERIOR. Un despliegue
# continuo que deja el entorno caido es peor que no tenerlo.

set -euo pipefail

DESTINO="${PRODUCCION_DESTINO:-/opt/produccion}"
RAMA="${PRODUCCION_RAMA:-develop}"
# --env-file es obligatorio: compose busca el .env junto al archivo que se le
# pasa (infra/), no en el directorio desde el que se invoca, y el nuestro esta
# en la raiz junto a .env.example.
COMPOSE="docker compose -p produccion --env-file .env -f infra/docker-compose.prod.yml"
ESPERA_SEGUNDOS="${PRODUCCION_ESPERA:-180}"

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

volver_atras() {
    registro "REVIRTIENDO a ${ACTUAL:0:7}"
    git reset --hard --quiet "$ACTUAL"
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

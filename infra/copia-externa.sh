#!/usr/bin/env bash
# Lleva la ultima copia de la base, cifrada, a una carpeta de otro sitio (RNF-02).
#
#   infra/copia-externa.sh                                     cifra y guarda la ultima copia
#   infra/copia-externa.sh abrir <archivo.cms> <clave.pem>     la descifra en la carpeta actual
#
# Cifra con un certificado publico: la clave que abre las copias NO esta en esta
# maquina, asi que quien entre en ella no puede leer las que ya salieron.
#
# Apagado mientras falte PRODUCCION_COPIA_EXTERNA. Ha de ser una carpeta de otro
# equipo ya montada; en el mismo disco sirve para probar, no de respaldo externo.

set -euo pipefail

if [ "${1:-}" = "abrir" ]; then
    CIFRADA="${2:?uso: infra/copia-externa.sh abrir <archivo.cms> <clave.pem>}"
    CLAVE="${3:?falta la clave privada}"
    SALIDA="$(basename "$CIFRADA" .cms)"
    [ ! -e "$SALIDA" ] || { echo "ERROR: ya existe $SALIDA aqui"; exit 1; }
    umask 077
    trap 'rm -f "$SALIDA.parcial"' EXIT
    # Falla si la copia fue alterada o cortada: el cifrado lleva su propia comprobacion.
    openssl cms -decrypt -binary -inform DER -in "$CIFRADA" -inkey "$CLAVE" -out "$SALIDA.parcial" \
        || { echo "ERROR: no se pudo abrir. La clave no es la suya, o la copia esta danada."; exit 1; }
    mv "$SALIDA.parcial" "$SALIDA"
    echo "abierta: $SALIDA"
    exit 0
fi

DESTINO="${PRODUCCION_COPIA_EXTERNA:-}"
CERTIFICADO="${PRODUCCION_COPIA_CERTIFICADO:-/etc/produccion-copias.pem}"
ORIGEN="${PRODUCCION_RESPALDOS:-/opt/produccion-respaldos}"
DIAS="${PRODUCCION_COPIA_DIAS:-90}"
BASE="${PRODUCCION_BASE:-produccion}"

[ -n "$DESTINO" ] || { echo "copia externa apagada: falta PRODUCCION_COPIA_EXTERNA"; exit 0; }
# No se crea: si el disco de fuera no esta montado, se guardaria aqui creyendo que salio.
[ -d "$DESTINO" ] || { echo "ERROR: no existe $DESTINO. Esta montado?"; exit 1; }
[ -r "$CERTIFICADO" ] || { echo "ERROR: falta el certificado $CERTIFICADO"; exit 1; }

COPIA=$(find "$ORIGEN" -maxdepth 1 -name "$BASE-*.dump" | sort | tail -n 1)
[ -n "$COPIA" ] || { echo "ERROR: no hay copias en $ORIGEN"; exit 1; }
CIFRADA="$DESTINO/$(basename "$COPIA").cms"

umask 077
trap 'rm -f "$CIFRADA.parcial"' EXIT
openssl cms -encrypt -binary -stream -aes-256-gcm -outform DER -in "$COPIA" -out "$CIFRADA.parcial" "$CERTIFICADO"
# Nunca menos que el original: una copia cortada por falta de sitio no pasa por buena.
[ "$(wc -c < "$CIFRADA.parcial")" -ge "$(wc -c < "$COPIA")" ] || { echo "ERROR: la copia quedo incompleta"; exit 1; }
mv "$CIFRADA.parcial" "$CIFRADA"
echo "copia cifrada: $CIFRADA ($(du -h "$CIFRADA" | cut -f1))"
if [ "$(stat -c %d "$DESTINO")" = "$(stat -c %d "$ORIGEN")" ]; then
    echo "AVISO: el destino esta en el mismo disco que las copias. No protege de perder el servidor."
fi

find "$DESTINO" -maxdepth 1 -name "$BASE-*.dump.cms" -mtime "+$DIAS" -print -delete

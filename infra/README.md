# La máquina de trabajo

Dónde corre el proyecto mientras se construye, y cómo sube solo lo que se
integra.

## Qué hay

| Archivo | Para qué |
|---|---|
| `docker-compose.prod.yml` | Lo que corre en la máquina: PostgreSQL, la API, la web y Caddy |
| `Caddyfile` | Lleva `/api/*` a la API y lo demás a la web |
| `portada/` | Solo se publica `version.json`, que dice qué versión corre |
| `actualizar.sh` | Despliegue continuo, con reversión si la versión nueva no levanta |
| `produccion-actualizar.{service,timer}` | Lo lanzan cada cinco minutos |
| `instalar-en-vm.sh` | Deja todo funcionando, una sola vez |

El `docker-compose.yml` de la raíz **no** es este: aquel es para desarrollo en
tu equipo, publica el backend en `localhost:8030` y no trae servidor web.

## Cómo entra el código

Tira, no le empujan. La máquina mira su rama cada cinco minutos y, si avanzó,
construye y levanta. Así no hay que guardar una clave privada en los secretos
del repositorio ni abrir SSH a los rangos de GitHub: la máquina solo necesita
salida a internet y una clave de despliegue **de solo lectura**.

Si la versión nueva no responde en tres minutos, vuelve a la anterior sola. Un
despliegue continuo que deja el entorno caído es peor que no tenerlo.

Si trae migraciones, antes copia la base en `~/produccion-antes-de-migrar` (sin copia no
despliega). Al volver atrás restaura esa copia, y lo que se hubiera guardado entretanto queda en
una base aparte, `produccion_antes_…`. Esa versión no se reintenta hasta que llegue otra o se borre
`~/produccion-antes-de-migrar/version-fallida`; las que fallan sin tocar la base, a la hora.

El guion sigue `develop` si no se le dice otra cosa. **La máquina de Oracle sigue
`main`**: lo que se integra en `develop` no se publica hasta que Mark autoriza
llevarlo a `main`. La rama se cambia sin tocar el unit:

```bash
echo 'PRODUCCION_RAMA=main' | sudo tee /etc/produccion-despliegue.env
sudo systemctl daemon-reload
```

## Dominio y cuentas

Se entra por <https://nt-produccion.duckdns.org>; Caddy renueva el certificado. Por la IP se
redirige al dominio, porque la sesión solo viaja cifrada.

La primera vez, con la base vacía, se carga el ejemplo inventado y se cambia enseguida la
contraseña de todas las cuentas. La contraseña se escribe cuando la pide, no va en el comando:

```bash
cd /opt/produccion
docker compose -p produccion --env-file .env -f infra/docker-compose.prod.yml run --rm migrar python -m app.cli ejemplo
docker exec -it produccion-backend python -m app.cli usuario supervision "Supervisión" supervision
docker exec -it produccion-backend python -m app.cli usuario planificacion "Planificación" planificacion
```

Lleva `noindex`, y el logotipo del cliente no se publica: espera su autorización escrita (#56).

## Las dos cuentas de la base

| Cuenta | Quién la usa | Qué puede |
|---|---|---|
| `produccion` | `migrar`, las copias y la restauración | Todo |
| `produccion_app` | La API y las tareas | Leer y escribir filas. El registro de cambios, solo leerlo y añadir |

`migrar` corre en cada despliegue, antes que la API: pone al día la base y prepara `produccion_app`. Su clave se crea al azar la primera vez y queda en el volumen `claves`; no hay que escribirla en ningún sitio. La contraseña de administración (`POSTGRES_PASSWORD`) no llega a la API.

Por eso en el servidor no aparece «Restaurar los datos de ejemplo»: vacía tablas enteras. Para cambiar la clave de la API:

```bash
docker run --rm -v produccion_claves:/claves alpine rm /claves/base
docker start -a produccion-migrar && docker restart produccion-backend produccion-tareas
```

## Respaldo y restauración (RNF-02)

`respaldo.sh --probar` guarda la base en un archivo, la restaura en una base aparte y compara cada tabla. `restaurar.sh` vuelve a una copia y deja al lado la base que había, sin borrarla. Para la API mientras cambia, pone al día la copia con `migrar` y arranca la API al terminar. El CI hace las dos cosas en cada PR.

En la máquina está activado desde el 2026-12-25. Para activarlo en otra:

```bash
sudo cp /opt/produccion/infra/produccion-respaldo.{service,timer} /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now produccion-respaldo.timer
sudo /opt/produccion/infra/respaldo.sh --probar
```

Copia cada día a las 02:30 UTC (21:30 en Lima) y guarda 30 días en `/opt/produccion-respaldos`. Para volver a una copia:

```bash
sudo /opt/produccion/infra/restaurar.sh /opt/produccion-respaldos/produccion-AAAAMMDD-HHMMSS.dump
```

Las copias quedan en la misma máquina: sirven contra un error, no contra perder el servidor. El 2026-12-25 se trajo una a la computadora de Mark y se restauró bien. Para llevarlas cifradas a otro sitio está `copia-externa.sh`, apagada hasta elegir dónde: [`docs/BACKUP_RESTORE.md`](../docs/BACKUP_RESTORE.md) explica cómo encenderla y cómo volver atrás en cada caso.

## Si algo va mal

```bash
cd /opt/produccion
docker compose -p produccion --env-file .env -f infra/docker-compose.prod.yml ps
docker compose -p produccion --env-file .env -f infra/docker-compose.prod.yml logs --tail 80
journalctl -u produccion-actualizar.service -n 50 --no-pager
```

La máquina **no debe tener cambios propios**. `actualizar.sh` avanza solo con
`merge --ff-only` y se detiene si encuentra algo local, en vez de pisarlo.

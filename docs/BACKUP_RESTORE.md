# Copias y restauración

Qué se copia, cómo se vuelve atrás y cuánto se tarda. La instalación de las tareas en el servidor está en [`infra/README.md`](../infra/README.md).

## Objetivos

Son orientativos: los confirma la empresa antes de usar datos reales.

| Objetivo | Propuesta | Hoy |
|---|---|---|
| Cuánto trabajo se puede perder (RPO) | 24 horas | Se cumple si el servidor sigue en pie: hay una copia diaria. Si se pierde la máquina, no hay copia fuera |
| Cuánto se tarda en volver (RTO) | 1 hora | Restaurar tarda segundos. Montar una máquina nueva no se ha ensayado |

## Qué hay

| Copia | Cuándo | Dónde | Cuánto se guarda |
|---|---|---|---|
| Diaria, restaurada y comparada tabla a tabla antes de darla por buena | 02:30 UTC | `/opt/produccion-respaldos` | 30 días |
| Antes de una versión con migraciones | Al desplegar | `~/produccion-antes-de-migrar` | 30 días, contados al hacer la siguiente |
| Cifrada, en otro sitio | Después de la diaria | **Apagada**: falta elegir dónde | 90 días |

La copia lleva toda la base. No lleva el `.env`, la configuración privada de Caddy ni la clave del asistente: sin el `.env` se puede restaurar igual, con contraseñas nuevas.

## La copia cifrada

`infra/copia-externa.sh` cifra con un certificado público y deja el resultado en una carpeta. La clave que la abre no está en el servidor: quien entre en él no puede leer las copias que ya salieron. Si se pierde esa clave, las copias no se pueden abrir.

El programa está probado con una carpeta local. **Eso no es un respaldo fuera del servidor** hasta que la carpeta sea de otro equipo, y el propio programa avisa cuando no lo es.

Para encenderla hace falta elegir el destino. Después:

1. En tu computadora, crea el par de claves. Pide una contraseña; guárdala junto con `copias.key` en el gestor de contraseñas.

   ```bash
   openssl req -x509 -newkey rsa:3072 -keyout copias.key -out copias.pem -days 3650 -subj /CN=copias-produccion
   ```

2. Lleva solo `copias.pem` al servidor, a `/etc/produccion-copias.pem`.
3. En el servidor, con la carpeta del otro equipo ya montada, escribe `PRODUCCION_COPIA_EXTERNA=/ruta/montada` en `/etc/produccion-copias.env`. Si la carpeta no existe, la copia falla en lugar de guardarse en el disco local.
4. En el servidor, instala la tarea y pruébala:

   ```bash
   sudo cp /opt/produccion/infra/produccion-respaldo.service /etc/systemd/system/
   sudo systemctl daemon-reload
   sudo systemctl start produccion-respaldo.service
   journalctl -u produccion-respaldo.service -n 20 --no-pager
   ```

Para abrir una, en tu computadora, con la clave:

```bash
infra/copia-externa.sh abrir produccion-AAAAMMDD-HHMMSS.dump.cms copias.key
```

El archivo que sale se restaura con `infra/restaurar.sh`. Contiene todos los datos sin cifrar: bórralo al terminar.

## Cómo volver atrás

| Qué pasó | Qué hacer | Qué se pierde |
|---|---|---|
| La versión nueva falla y no cambió la base | Nada: el despliegue vuelve solo a la anterior | Nada |
| La versión nueva migró la base y falla al arrancar | Nada: el despliegue restaura la copia que hizo antes | Lo guardado entre la copia y la vuelta atrás sale de la base en uso. Queda en la base `…_antes_…`, sin recuperación automática |
| El fallo se descubre más tarde, con trabajo ya guardado | Corregir hacia delante, con otra versión. No restaurar | Nada |
| Alguien borró o estropeó datos | `infra/restaurar.sh` con la copia elegida, o copiar solo esas filas a mano | Lo guardado desde esa copia. La base que había queda al lado |
| Se perdió el servidor | Máquina nueva, `infra/README.md` y la última copia externa | Todo lo posterior a esa copia. **Hoy, todo**, porque no hay copia externa |

Regla para las migraciones nuevas: primero solo añaden. Quitar una columna o una tabla lleva dos versiones: una que deja de usarla y otra, más tarde, que la quita. Así se puede volver a la versión anterior sin tocar la base.

## Medido

Con los datos de ejemplo (copia de 264 KB), en una computadora de trabajo el 2027-01-01. Con más datos tardará más.

| Paso | Tiempo |
|---|---|
| Copiar | 2,5 s |
| Cifrar | 2,4 s |
| Descifrar | 0,7 s |
| Restaurar | 9,3 s |

El CI repite el recorrido en cada PR: copia, restaura y compara, cifra, comprueba que no se abre con otra clave ni alterada, la abre y comprueba que es idéntica.

## Por ensayar

- Recuperar en una máquina nueva, de principio a fin y con el reloj en marcha.
- La copia externa contra el destino real, cuando se elija.

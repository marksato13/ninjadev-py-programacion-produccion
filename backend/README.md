# Servidor

FastAPI, SQLAlchemy y PostgreSQL. El diseño está en [`docs/04-analisis-y-diseno.md`](../docs/04-analisis-y-diseno.md) y las tablas en [`docs/05-modelo-de-datos.md`](../docs/05-modelo-de-datos.md).

| Carpeta | Qué hay |
|---|---|
| `app/motor/` | Cálculo puro: sin base, red ni reloj |
| `app/modules/` | Un módulo por dueño de datos. Solo se hablan por su `service.py` |
| `app/api/` | Rutas, permisos y validación de entrada |
| `alembic/` | Migraciones |
| `openapi.json` | Contrato. Se regenera con `python -m app.contrato` |

## Variables

| Nombre | Para qué |
|---|---|
| `DATABASE_URL` | Base de datos. Sin ella el servidor arranca y solo responde `/health` |
| `DATABASE_URL_FILE` | Archivo con esa dirección, si `DATABASE_URL` no está. En el servidor lo escribe `python -m app.permisos` |
| `TEST_DATABASE_URL` | Base de las pruebas. **Se borra entera** en cada ejecución; su nombre debe llevar «pruebas» |
| `APP_NOW` | Fija la hora en pruebas y demostraciones. No se define en producción |

## Órdenes

```bash
alembic upgrade head                                   # crea o pone al día la base
python -m app.cli ejemplo                              # datos inventados; solo en una base vacía
python -m app.cli usuario ana "Ana" supervision        # crea una cuenta; pide la contraseña
python -m app.cli sin-codigo ana                       # le quita la verificación en dos pasos
python -m app.cli baja ana                             # la desactiva y cierra sus sesiones
uvicorn app.main:app --reload --port 8030
python -m pytest -q
```

Sin `TEST_DATABASE_URL` las pruebas que necesitan PostgreSQL se omiten y lo dicen; en el CI fallan.

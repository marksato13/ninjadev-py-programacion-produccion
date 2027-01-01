# Frontend

Sistema web de programación de producción: web pública, acceso y pantallas por área. Todo sale de la API y se guarda en ella: el navegador no calcula el programa ni lo conserva. Los cambios de otra persona aparecen en unos cinco segundos (RNF-04). Ctrl+K busca una O.P.P. desde cualquier pantalla.

```bash
cd frontend
npm ci
npm run dev
```

Necesita la API en marcha en `http://127.0.0.1:8030`, o donde diga `API_URL`, con la base creada y el ejemplo cargado: mira [backend/README.md](../backend/README.md). Se entra con cualquier cargo (`supervision`, `planificacion`, `ventas`…) y la contraseña `demo`.

| Ruta | Qué hay |
|---|---|
| `/`, `/productos`, `/servicios`, `/nosotros`, `/blog`, `/contacto` | Web pública |
| `/acceso` | Inicio de sesión |
| `/sistema` | Inicio, según el cargo |
| `/sistema/…` | Las pantallas de cada área, con su permiso, en `lib/menu.ts` |

## Comprobaciones

Las mismas que corre el CI:

```bash
npx eslint . --max-warnings 0
npm test
npm run build
npm run e2e
```

`npm run e2e` abre la web construida en Google Chrome y la usa como una persona, contra una API y una base de verdad: acceso, los flujos de cada área y un pedido que las recorre todas, dos personas a la vez, caída del servidor, impresión, accesibilidad automática y desborde de 360 a 1440 px. Necesita:

- Google Chrome y un `npm run build` previo.
- Las dependencias del servidor, en `backend/.venv` o en el Python que diga `PYTHON`.
- `TEST_DATABASE_URL`, como en [backend/README.md](../backend/README.md). Crea y borra las bases `pruebas_e2e_0`, `1` y `2`.

Las pruebas de `lib/` usan `lib/plan.fixture.json`, que escribe el servidor. Si cambia la respuesta de la API, `tests/api/test_foto.py` falla y dice cómo regenerarla.

Los tipos de la API están en `lib/api-types.ts` y salen de `backend/openapi.json` con `npm run types`.

## En un servidor

| Variable | Para qué |
|---|---|
| `API_URL` | Dirección interna de la API. El navegador nunca la ve: pide a `/api` |
| `DEMO_ACCESS=1` | Enseña las entradas de demostración. Solo con datos inventados |

Las cuentas se crean en el servidor de la API, con `python -m app.cli usuario`. La sesión va en una cookie `Secure`: fuera de `localhost` hace falta HTTPS para entrar.

## Marca

«Sendalba» es ficticia y su logo está dibujado en `components/logo.tsx`. Colores, letra y piezas, en [DESIGN.md](DESIGN.md). La marca de la empresa no se usa: falta el permiso escrito (#56).

## Dónde está cada cosa

- `app/(web)/`, `components/site/`: web pública. Lee en el servidor con `lib/site-data.ts` y funciona sin JavaScript, salvo el formulario de contacto.
- `app/sistema/`: sistema interno, con sesión.
- `components/kit.tsx`: tabla y formulario comunes de las áreas.
- `lib/api.ts`: peticiones y paso de la respuesta de la API a lo que usan las pantallas.
- `lib/plan.ts`, `sheet.ts`: carga, cumplimiento, estados y hoja, sin React. Solo presentan; programar lo hace `backend/app/motor/`.
- `components/screens/`: una pantalla por archivo.
- `components/store.ts`: el programa a la vista, los cambios en cola, «Deshacer» y el aviso si el servidor no responde.

La dirección visual y sus motivos están en [DESIGN.md](DESIGN.md).

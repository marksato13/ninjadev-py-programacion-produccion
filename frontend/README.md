# Frontend

Sistema web de programación de producción: acceso, menú y siete pantallas. Los datos son inventados. Todavía no usa la API: lo que se cambia se guarda en ese navegador (`localStorage`), las demás personas no lo ven (RNF-04 pendiente), y se restablece desde el menú de la cuenta. Ctrl+K busca una O.P.P. desde cualquier pantalla.

```bash
cd frontend
npm ci
npm run dev
```

En desarrollo se entra con `supervision` o `planificacion` y la contraseña `demo`.

| Ruta | Pantalla | Requisitos |
|---|---|---|
| `/acceso` | Inicio de sesión | |
| `/` | Portal de inicio: cómo va la semana, accesos directos y lo que hay que resolver | |
| `/pedidos` | Registro de pedido, con pegado desde Excel | RF-02, RF-03 |
| `/programa` | Programa de la semana, por área o por pedido | RF-01 |
| `/reprogramar` | Urgentes, cambios de fecha y esperas | RF-05, RN-04, RN-11, RN-13 |
| `/personas` | Personas por actividad y capacidad | RF-06, RF-18, RF-21 |
| `/hoja` | Hoja del día: A4, texto y Excel | RF-07, RF-17, RF-20 |
| `/avance` | Tablero y registro de avance | RF-08, RF-16, RF-19 |

## Comprobaciones

Las mismas que corre el CI:

```bash
npx eslint . --max-warnings 0
npm test
npm run build
npm run e2e
```

`npm run e2e` abre la web construida en Google Chrome y la usa como una persona: acceso, los flujos de las siete pantallas, guardado, impresión, accesibilidad automática y desborde de 360 a 1440 px. Necesita Chrome instalado y un `npm run build` previo. Las pruebas están en `e2e/`.

## Usuarios en un servidor

Sin estas variables nadie puede entrar en producción:

- `SESSION_SECRET`: 32 caracteres o más, para firmar la sesión.
- `APP_USERS`: lista JSON de cuentas. `npm run usuario` crea cada una con su contraseña cifrada.
- `DEMO_ACCESS=1`: abre las cuentas de demostración si no hay `APP_USERS`. Solo para una muestra con datos inventados.

El freno de intentos vive en la memoria del proceso: con varios procesos hay que llevarlo a la base de datos.

## Logotipo de la empresa

No está en el repositorio: falta el permiso escrito (#56). Para verlo en tu máquina, pon en `public/marca/` estos archivos y recarga:

- `logo-color.png`, para fondos claros.
- `logo-blanco.png`, para fondos oscuros.
- `nombre.txt`, con el nombre de la empresa. Es el texto alternativo del logotipo.

Git ignora esa carpeta. No la fuerces con `git add -f`.

## Dónde está cada cosa

- `lib/`: cálculo del plan, sin React, con pruebas en `lib/*.test.ts`. Es provisional: cuando exista la API, el cálculo lo hace `backend/app/motor/`.
- `components/screens/`: una pantalla por archivo.
- `components/store.ts`: lectura y cambios del plan, con «Deshacer».

La dirección visual y sus motivos están en [DESIGN.md](DESIGN.md).

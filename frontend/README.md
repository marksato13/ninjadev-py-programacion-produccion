# Frontend

Una pantalla: el programa de la semana (RF-01), con datos inventados. Todavía no usa la API.

```bash
cd frontend
npm ci
npm run dev
```

Comprobaciones, las mismas que corre el CI:

```bash
npx eslint . --max-warnings 0
npm test
npm run build
```

Los datos están en `data/sample-week.json`. Los genera el motor del servidor; para cambiarlos se edita `data/generate.py` y se ejecuta desde la raíz:

```bash
python frontend/data/generate.py
```

La dirección visual y sus motivos están en [DESIGN.md](DESIGN.md).

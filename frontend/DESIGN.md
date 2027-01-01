# Sistema de diseño de Sendalba

La web y el sistema comparten color, letra, iconos y piezas. Los valores viven en `app/globals.css` (`:root`); la web pública añade su composición en `app/(web)/web.css`. Aquí está el porqué de cada uno.

**Lectura del encargo.** Web: empresa que fabrica señales, para quien compra para una obra, una calle o una planta. Sistema: herramienta de trabajo para supervisión y planta, en escritorio, tablet y teléfono.

| | ENERGY | RHYTHM | MOTION |
|---|---|---|---|
| Web pública | 2 | 3 | 1 |
| Sistema | 1 | 2 | 1 |

**Idea que lo une: la luz sobre la señal.** Una señal no brilla sola, devuelve la luz. De ahí salen la portada que enciende y apaga los faros, el captafaro ámbar del logo y el ámbar como único acento.

## Marca

| Decisión | Valor | Motivo |
|---|---|---|
| Nombre | Sendalba, de senda y alba | Inventado. Dice camino y luz sin describir un producto concreto |
| Símbolo | Placa azul con una S trazada como vía de doble curva; su último tramo es ámbar | Se lee a 16 px y el tramo ámbar es el captafaro. `components/logo.tsx` y `app/icon.svg` |
| Marca real | No se usa | Falta el permiso escrito (#56) |

## Color

| Token | Valor | Uso |
|---|---|---|
| `--brand` | `#0b53a6` | Acción, selección, enlace y trabajo hecho. Es el azul de las señales de obligación |
| `--brand-strong`, `--brand-soft`, `--brand-line` | `#083f80`, `#e7f0fb`, `#a9c7ea` | Pulsado, fondo suave y borde |
| `--night`, `--night-2`, `--night-3` | `#0c1828`, `#16263b`, `#2a3d55` | Menú, pie y portada |
| `--amber` | `#ffb300` | Aviso en el sistema y «Pedir cotización» sobre fondo oscuro. Como texto, nunca |
| `--red`, `--red-fill` | `#b3151f`, `#d3212c` | Solo lo atrasado, lo que no cabe o un error |
| `--ink`, `--ink-2`, `--ink-3` | `#101b2a`, `#33445a`, `#54657a` | Texto, secundario y notas. Todos pasan de 4,5:1 |
| `--page`, `--card`, `--line` | `#f2f5f9`, `#fff`, `#d5dde7` | Fondo, tarjeta y separación |

- **No hay verde en la interfaz.** Lo que va bien es azul con una marca. Azul, ámbar y rojo se distinguen también con daltonismo.
- Excepción: la señal de evacuación del catálogo es verde porque así es el producto.
- Un estado siempre lleva texto. El color solo lo acompaña.
- El significado de los colores en el programa actual de la empresa sigue por confirmar (pregunta 12).

## Letra

Archivo, una sola familia variable. Ancha (`font-stretch: 112%`) en títulos y cifras grandes, normal en lo demás: recuerda al rótulo sin necesitar una segunda letra. Títulos en minúscula, porque se leen antes que en mayúscula. Cifras tabulares en tablas. Mínimo 13 px, salvo en papel.

## Espacio y forma

- Radio de 10 px en tarjetas y botones, 6 px en lo que va dentro. En la web, 14 a 18 px en las imágenes.
- Las tarjetas van con borde y sin sombra. La sombra queda para lo que flota: menús, avisos y asistente.
- Controles de 44 px como mínimo.

## Iconos

Phosphor en dos tonos (MIT), solo los que se usan, en `components/icon-paths.ts`. Lo genera `arte/iconos.mjs`. Cada pantalla tiene el suyo y es el mismo en el menú, el inicio y su cabecera. Siempre acompañan a un texto o a un botón con nombre.

## Imágenes

Son modelos 3D propios, hechos con Blender: sin fotos ajenas ni de la empresa.

| Carpeta | Qué hay |
|---|---|
| `arte/caras.mjs` | Las caras de las señales. Letra Overpass (OFL) y pictogramas Phosphor (MIT) |
| `arte/renders.py` | Los productos, la vía de noche y el robot |
| `arte/webp.py` | Pasa los renders a `public/` en dos tamaños |

## Piezas

| Pieza | Dónde | Regla |
|---|---|---|
| Botón | `.btn` | `.primary` una vez por pantalla; `.quiet` para lo secundario; `.signal` (ámbar) solo sobre fondo oscuro o azul |
| Cabecera | `PageHead` | Icono, título, una frase y las acciones |
| Cifras | `.figures` | Una principal con su barra y las demás de apoyo. En rojo solo si hay algo que resolver |
| Estado | `Pill` | Texto y color |
| Aviso | `Notice` | Icono, qué pasa y qué hacer |
| Tabla | `DataTable` | Pasa a fichas cuando su contenedor baja de 640 px |
| Pestañas | `Segmented` | Opciones de una misma vista |
| Producto | `Drawing` | Imagen decorativa: el nombre va escrito al lado |

## Paneles

- **Inicio:** cuánto se cumple el plan, qué falta hoy y la semana día a día, con lo hecho dentro de lo planificado.
- **Tablero:** la curva planificada va discontinua y la hecha, continua y más gruesa. Al señalar un día salen sus cifras.
- **Carga por área:** un solo azul, más intenso cuanto más llena. Ámbar cerca del tope y rojo si no cabe.
- **Indicadores:** primero lo que necesita atención en cualquier área, luego cada área.
- Un eje por gráfico, y toda cifra dibujada se puede leer también como texto.

## Asistente

Un robot de obra con chaleco. Está quieto hasta que pasa algo: saluda, piensa o celebra, y vuelve a parar. Se carga al final; si el equipo no tiene aceleración gráfica, se ve su retrato, porque dibujarlo con el procesador congela la página. Se puede apagar desde el menú de la cuenta.

## Web pública

- **Portada:** la vía de noche a sangre. El botón apaga los faros y enseña qué pasa sin lámina retrorreflectiva. Es el único efecto, y lo mueve quien mira.
- Las secciones cambian de composición según lo que cuentan: categorías, recorrido de un pedido, productos, qué hace falta para cotizar y artículos.
- Franja en todas las páginas: empresa ficticia y datos inventados. Correo `.test` y teléfono de ceros.

## Tamaños

- Menú completo desde 1200 px; angosto, con icono y nombre corto, entre 900 y 1199. Por debajo, cajón y barra inferior con las cinco pantallas que se consultan en planta.
- La semana se ve entera si su contenedor mide 900 px o más. Si no, un día cada vez.
- El botón que cierra un trabajo largo queda fijo abajo desde 700 px, junto a lo que falta.

## Movimiento

| Elemento | Qué hace | Motivo |
|---|---|---|
| Botón | `scale(.97)`, 120 ms | Confirma la pulsación |
| Barra de carga | `transform`, 200 ms | Muestra que la carga cambió |
| Cajón, ficha y aviso | `transform`, 220 ms | Indica de dónde salen |
| Faros | `opacity`, 220 ms | Compara las dos escenas en el mismo sitio |
| Producto, al señalarlo | `scale(1.035)`, 260 ms | Dice que se puede abrir |

Con `prefers-reduced-motion` no se mueve nada.

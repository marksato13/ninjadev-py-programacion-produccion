# Sistema de diseño de Sendalba

La web y el sistema comparten color, letra, iconos y piezas. Los valores viven en `app/globals.css` (`:root`); la web pública añade su composición en `app/(web)/web.css`. Aquí está el porqué de cada uno.

**Lectura del encargo.** Web: empresa que fabrica señales, para quien compra para una obra, una calle o una planta. Sistema: herramienta de trabajo para supervisión y planta, en escritorio, tablet y teléfono.

| | ENERGY | RHYTHM | MOTION |
|---|---|---|---|
| Web pública | 2 | 3 | 1 |
| Sistema | 1 | 2 | 1 |

**Idea que lo une: la luz sobre la señal.** Una señal no brilla sola, devuelve la luz. De ahí salen la portada que enciende y apaga los faros, el punto del logo y el naranja alba como único acento.

## Marca

| Decisión | Valor | Motivo |
|---|---|---|
| Nombre | Sendalba, de senda y alba | Inventado. Dice camino y luz sin describir un producto concreto |
| Símbolo | Placa índigo con una S trazada como vía de doble curva; su último tramo es naranja alba | Se lee a 16 px y ese tramo es el captafaro. `components/logo.tsx` y `app/icon.svg` |
| Marca real | No se usa | Falta el permiso escrito (#56) |

## Color

| Token | Valor | Uso |
|---|---|---|
| `--brand` | `#2541b2` | Acción, selección, enlace y trabajo hecho. Es el índigo del cielo de la portada |
| `--brand-strong`, `--brand-soft`, `--brand-line` | `#1b3088`, `#ebeffc`, `#b3c1f0` | Pulsado, fondo suave y borde |
| `--night`, `--night-2`, `--night-3` | `#10142c`, `#1b2143`, `#333b66` | Menú, pie y portada |
| `--dawn`, `--horizon` | `#ff8a4c`, de noche a alba | «Pedir cotización» sobre fondo oscuro, el punto del logo y el cierre de cada página. Es la mitad «alba» del nombre |
| `--studio` | `#e4e9fb` a `#fdeee4` | Fondo de los productos: el mismo cielo, muy claro |
| `--amber` | `#ffb300` | Solo avisos en el sistema. Como texto, nunca |
| `--red`, `--red-fill` | `#b3151f`, `#d3212c` | Solo lo atrasado, lo que no cabe o un error |
| `--ink`, `--ink-2`, `--ink-3` | `#141830`, `#3a4160`, `#5b6282` | Texto, secundario y notas. Todos pasan de 4,5:1 |
| `--page`, `--card`, `--line` | `#f4f5fb`, `#fff`, `#d9dcea` | Fondo, tarjeta y separación |

- **No hay verde en la interfaz.** Lo que va bien es azul con una marca. Azul, ámbar y rojo se distinguen también con daltonismo.
- Excepción: la señal de evacuación del catálogo es verde porque así es el producto.
- Un estado siempre lleva texto. El color solo lo acompaña.
- El significado de los colores en el programa actual de la empresa sigue por confirmar (pregunta 12).

### Modo oscuro

Un botón con una luna en la web, el acceso y el portal. Se guarda en el equipo y vale para los tres. Cambia solo los valores de `:root`, no las piezas.

- `--brand-ink` es el azul para texto e iconos, y `--chart` el de los gráficos. En claro son iguales que `--brand`; en oscuro se aclaran para leerse.
- La hoja de trabajo y todo lo impreso siguen en claro, porque son papel.

### Marcas y WhatsApp

- La franja de marcas va bajo la portada y se mueve sin parar porque así la pidió Mark. Se detiene al pasar el mouse y queda quieta con movimiento reducido. Mark pidió quitar el botón de pausa. El texto de encima le dice a quien compra para qué le sirven. Las siete marcas son inventadas.
- El botón de WhatsApp es azul y no verde: la marca no usa verde, y el icono ya se reconoce. Es un círculo que al llegar late tres veces y enseña su texto una vez; luego, al pasar el mouse o con el teclado. En el teléfono, solo el círculo.

## Letra

Archivo, una sola familia variable. Ancha (`font-stretch: 112%`) en títulos y cifras grandes, normal en lo demás: recuerda al rótulo sin necesitar una segunda letra. Títulos en minúscula, porque se leen antes que en mayúscula. Cifras tabulares en tablas. Mínimo 13 px, salvo en papel.

## Espacio y forma

- La web usa tres distancias: `--section` entre secciones (56 a 112 px), `--group` entre el título y su contenido (24 a 48 px) y `--piece` entre tarjetas (12 a 24 px). Crecen con la pantalla. Lo relacionado queda cerca y cada sección respira igual en todas las páginas.
- Radio de 10 px en tarjetas y botones, 6 px en lo que va dentro. En la web, 14 a 18 px en las imágenes.
- Las tarjetas van con borde y sin sombra. La sombra queda para lo que flota: menús, avisos y asistente.
- Controles de 44 px como mínimo.
- La página no enseña barra de desplazamiento, porque Mark la pidió fuera. Las tablas y los paneles conservan una fina, que avisa de que hay más.
- El contenido crece hasta 1560 px en la web y 1640 px en el sistema, para no dejar vacías las pantallas grandes.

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

- **Portada:** la vía de noche a sangre. Los faros se encienden al pasar el mouse, y el botón hace lo mismo con teclado. Sin mouse empiezan encendidos. Es el único efecto, y lo mueve quien mira.
- Las secciones cambian de composición según lo que cuentan: categorías, recorrido de un pedido, productos, qué hace falta para cotizar y artículos.
- El pie dice que el contacto es inventado, y el formulario, que no se escriban datos reales. Correo `.test` y teléfono de ceros.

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

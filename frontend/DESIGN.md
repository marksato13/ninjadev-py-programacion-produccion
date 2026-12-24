# Dirección visual

Herramienta de trabajo para quien supervisa la producción, en escritorio y en tablet dentro de la planta. Primero la claridad.

Dial: ENERGY 1 / RHYTHM 1 / MOTION 1

| Decisión | Valor | Motivo |
|---|---|---|
| Elemento propio | Barra de carga en cada casilla, que separa el pedido elegido del resto | Responde a la vez qué se hace y cuánto queda libre |
| Azul | `#1D3F91` | La tinta azul con que se traza el metal en taller. Marca hoy, la carga y el foco |
| Rojo | `#B3261E`, solo «Urgente» | El rojo ya indica prioridad en el programa actual (pregunta 12). No se usa verde: su significado sigue sin respuesta |
| Ámbar | `#FFD27A`, solo lo que llega tarde | Tiene que distinguirse del rojo de prioridad. Siempre lleva texto |
| Tema | Claro, sin selector | Se usa con luz de planta y acompaña a la hoja impresa |
| Letra | Archivo variable | Su eje de ancho estrecha las casillas sin achicar el texto: los seis días caben a 768 px |
| Forma | Tabla con líneas, sin tarjetas ni sombras | Se comparan áreas y días; las cajas estorban |
| Identidad | Sin logotipo ni nombre de la empresa cliente | Repositorio público y autorización pendiente (#56) |

## Tamaños

- Más de 700 px: las ocho áreas por los seis días.
- Hasta 700 px: un día cada vez, con un selector que muestra cuántas tareas tiene cada uno.
- Controles de 44 px como mínimo y texto de 13 px como mínimo.

## Movimiento

| Elemento | Qué hace | Motivo |
|---|---|---|
| Barra de carga | `transform`, 180 ms | Muestra qué parte de la carga es del pedido elegido |

Se apaga con `prefers-reduced-motion`. No hay más animaciones.

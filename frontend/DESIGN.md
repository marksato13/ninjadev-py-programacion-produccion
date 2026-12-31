# Dirección visual

Herramienta de trabajo para supervisión y planificación, en escritorio y en tablet dentro de la planta. Sigue el prototipo de alta fidelidad del repositorio privado y lo mejora. Primero la claridad.

Dial: ENERGY 2 / RHYTHM 2 / MOTION 1

El acceso y el inicio son la portada del portal y llevan el color. Las pantallas de trabajo siguen sobrias: ahí manda el dato.

| Decisión | Valor | Motivo |
|---|---|---|
| Elemento propio | Franja ámbar y negra | Es la cinta de señalización de la planta. Aparece en el acceso, el menú y la hoja |
| Negro | `#111111` | Menú, botón principal y opción elegida |
| Ámbar | `#F7A600`, fondo o borde, nunca texto | Dónde estoy: opción activa y día de hoy. También avisa de que algo está cerca del tope |
| Rojo | `#B42318` | Solo lo que no cabe, está atrasado o tiene un error. La prioridad alta va en negro para no confundirse |
| Verde | `#1E7B34` | Estados que van bien: «En plazo», «Entra en el turno», hecho. Su significado en el programa actual sigue por confirmar (pregunta 12); siempre lleva texto |
| Carga | Gris oscuro mientras cabe, ámbar cerca del tope, rojo si no alcanza | Igual que en el prototipo: si todo lo normal es verde, lo que no cabe deja de verse |
| Letra | Barlow Condensed en títulos, Barlow en el resto | Nace de rótulos y matrículas; la estrecha deja títulos grandes sin ocupar ancho |
| Tema | Claro, sin selector | Se usa con luz de planta y acompaña a la hoja impresa |
| Cajas | Tarjetas blancas de 8 px, sin sombra | Separan tareas distintas. La sombra queda para lo que flota |
| Iconos | Trazo propio, solo en menú y botones conocidos | Ayudan a localizar; siempre llevan nombre |
| Identidad | «Nortevía», marca ficticia con dibujo propio en `components/logo.tsx`: escudo de ruta y una N cuya diagonal es una vía | El repositorio y la web son públicos, y falta la autorización para usar la marca de la empresa (#56) |
| Acceso | Pórtico de carretera sobre una vía en perspectiva, en SVG. El cielo cambia con la hora de la planta | Es lo que la planta señaliza; no usa fotos sin permiso |
| Rombo ámbar | Un icono por pantalla: acceso, accesos directos y cabecera | Señal preventiva. El mismo dibujo dice siempre la misma pantalla |
| Avance del inicio | Camión sobre la vía y poste con bandera | El camión es lo hecho; el poste, lo que tocaba a esta hora. Las cifras van escritas debajo |
| Botón ámbar | Solo «Entrar al portal» | Es la única acción de esa pantalla |
| Menú | Gris oscuro `#2b2b2a` con ámbar | El escudo y el nombre en blanco se leen, y el ámbar queda para lo activo |

## Web pública

Dial: ENERGY 2 / RHYTHM 3 / MOTION 1. Es para quien compra señales para una obra, una calle o una planta. Estilos en `app/(web)/web.css`.

| Decisión | Valor | Motivo |
|---|---|---|
| Portada | Un panel de destino sobre la vía. Las categorías son los destinos y la pestaña de salida pide la cotización | Es el producto haciendo de menú, no un adorno |
| Verde guía | `#0B5A3C`, en los paneles, el paso actual y el escudo | Color de los paneles informativos. No se usa para estados |
| Dibujos | SVG propios en `components/site/drawing.tsx`, uno por producto | Sin fotos ajenas ni de la empresa |
| Faros | Un botón apaga y enciende la luz sobre una señal | Explica la retrorreflexión. Es el único efecto, y lo mueve quien mira |
| Aviso | Franja negra en todas las páginas: empresa ficticia, datos inventados | Nadie debe confundirla con una empresa real |
| Contacto | Correo `.test` y teléfono de ceros | No pueden ser de nadie |

## Qué mejora del prototipo

- Los avisos llevan a la pantalla que los resuelve.
- Reprogramar calcula las tres salidas y las compara antes de confirmar.
- Todo cambio con aviso se puede deshacer, y el aviso no se cierra mientras se señala.
- Lo escrito en un pedido sin guardar sigue ahí al volver de otra pantalla.
- Los errores del pegado se corrigen en la misma fila.
- Personas reúne en la fila del área los presentes, la carga y las horas extra, y debajo sus actividades.
- Reprogramar pone el antes y el después de cada día en la misma columna.

## Tamaños

- Menú completo desde 1200 px; angosto, con icono y nombre corto, entre 900 y 1199. Por debajo, cajón y barra inferior con las cinco pantallas que se consultan en planta.
- En el teléfono los filtros del programa se abren con un botón, que dice cuántos hay puestos.
- La semana se ve entera si su contenedor mide 900 px o más. Si no, un día cada vez.
- Las tablas pasan a fichas cuando su contenedor baja de 640 px: el nombre arriba y los datos en rejilla, cada uno con su rótulo.
- El botón que cierra un trabajo largo (guardar un pedido, confirmar una reprogramación) queda fijo abajo desde 700 px, junto a lo que falta.
- Controles de 44 px como mínimo y texto de 13 px como mínimo, salvo en papel.

## Movimiento

| Elemento | Qué hace | Motivo |
|---|---|---|
| Botón | `scale(.97)`, 120 ms | Confirma la pulsación |
| Barra de carga | `transform`, 200 ms | Muestra que la carga cambió |
| Cajón, ficha y aviso | `transform`, 220 ms | Indica de dónde salen |

Se apaga con `prefers-reduced-motion`.

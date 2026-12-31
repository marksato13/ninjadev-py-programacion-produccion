"""Contenido de ejemplo de la web pública. La empresa es ficticia y los textos son propios."""

# Categoría, dirección, nombre, dibujo, resumen, detalle y usos.
PRODUCTS: list[tuple[str, str, str, str, str, str, list[str]]] = [
    ("vertical", "senales-reglamentarias", "Señales reglamentarias", "reglamentaria",
     "Indican lo que está prohibido, restringido u obligado en la vía.",
     "Pare, ceda el paso, velocidad máxima, prohibido estacionar y las demás señales que obligan a quien conduce. Se fabrican con fondo de aluminio, fibra o panel compuesto, y lámina retrorreflectiva elegida según la vía.",
     ["Cruces e intersecciones", "Zonas escolares", "Vías internas de plantas y condominios"]),
    ("vertical", "senales-preventivas", "Señales preventivas", "preventiva",
     "Avisan con anticipación de un peligro o de un cambio en la vía.",
     "Rombos de fondo amarillo para curvas, pendientes, cruces peatonales, reductores y vías sinuosas. El tamaño depende de la velocidad: a más velocidad, hace falta leerlas desde más lejos.",
     ["Curvas y pendientes", "Cruces peatonales y ciclistas", "Accesos a obras y plantas"]),
    ("vertical", "senales-informativas", "Señales informativas", "informativa",
     "Orientan sobre destinos, distancias y servicios.",
     "Paneles de destino, de distancia, de kilometraje y de servicios. Cada panel se diseña a medida: el texto define el alto de letra y el alto de letra define el tamaño del panel.",
     ["Carreteras y accesos", "Parques, campus y centros logísticos", "Rutas turísticas"]),
    ("vertical", "senales-elevadas", "Señales elevadas", "elevada",
     "Paneles sobre la calzada, en pórtico o en bandera.",
     "Para vías de varios carriles donde una señal lateral queda tapada por el tránsito. Incluyen la estructura, el panel y el sistema de fijación.",
     ["Vías expresas", "Peajes y accesos con carriles separados", "Pasos a desnivel"]),
    ("vertical", "senales-para-calles", "Señales para calles", "calle",
     "Placas con el nombre y la cuadra de cada calle.",
     "Placas de una o dos caras para poste o pared, con el nombre de la vía, la numeración y el escudo o color que defina la municipalidad.",
     ["Municipalidades", "Urbanizaciones y condominios", "Parques industriales"]),
    ("vertical", "senales-para-obras", "Señales para obras", "obra",
     "Señalización temporal para trabajos en la vía.",
     "Rombos y paneles de fondo naranja, caballetes, paletas de pare y siga, y soportes que se arman y se trasladan sin herramientas. Pensadas para moverse con el avance de la obra.",
     ["Mantenimiento de vías", "Redes de agua, gas y fibra", "Desvíos temporales"]),
    ("vertical", "postes-y-estructuras", "Postes y estructuras", "poste",
     "Soportes metálicos y de concreto para señales y paneles.",
     "Postes de tubo metálico con franjas pintadas, postes de concreto y estructuras para paneles grandes. Se entregan con anclaje o listos para empotrar.",
     ["Señales laterales", "Paneles informativos", "Hitos y delineadores"]),
    ("vertical", "dispositivos-de-seguridad-vial", "Dispositivos de seguridad vial", "cono",
     "Conos, barreras y tranqueras para ordenar el tránsito.",
     "Elementos portátiles que separan carriles, cierran accesos y protegen zonas de trabajo. Todos llevan material retrorreflectivo para uso nocturno.",
     ["Cierres de carril", "Eventos y operativos", "Zonas de carga"]),
    ("horizontal", "demarcacion-en-pavimento", "Demarcación en pavimento", "pavimento",
     "Líneas, flechas y símbolos pintados en la calzada.",
     "Líneas centrales, de borde y de carril, flechas y leyendas. Se aplica pintura de tránsito o termoplástico con microesferas de vidrio, que son las que devuelven la luz de los faros.",
     ["Carreteras y avenidas", "Patios de maniobras", "Vías internas"]),
    ("horizontal", "demarcacion-de-ciclovias", "Demarcación de ciclovías", "ciclovia",
     "Carriles, cruces y símbolos para bicicletas.",
     "Color de fondo antideslizante, línea de separación, símbolo de bicicleta y cruces señalados. Se combina con hitos cuando la ciclovía comparte calzada.",
     ["Ciclovías urbanas", "Campus y parques", "Cruces compartidos"]),
    ("horizontal", "demarcacion-de-estacionamientos", "Demarcación de estacionamientos", "bahias",
     "Plazas numeradas, flechas y zonas peatonales.",
     "Trazado y pintado de plazas, numeración, plazas accesibles, sentidos de circulación y pasos peatonales. Se entrega con el plano de distribución.",
     ["Centros comerciales", "Oficinas y edificios", "Plantas industriales"]),
    ("horizontal", "demarcacion-en-zonas-urbanas", "Demarcación en zonas urbanas", "cebra",
     "Cruces peatonales, sardineles y zonas escolares.",
     "Pasos de cebra, líneas de pare, sardineles pintados y zonas de parada. En vías con mucho tránsito se recomienda termoplástico, que dura más que la pintura.",
     ["Cruces peatonales", "Zonas escolares", "Paraderos"]),
    ("horizontal", "marcas-elevadas", "Tachas y marcas elevadas", "tacha",
     "Marcadores retrorreflectivos que delinean la vía de noche.",
     "Conocidas como ojos de gato. Se pegan sobre el pavimento y muestran el recorrido del carril cuando la lluvia o la oscuridad ocultan la pintura.",
     ["Curvas y bermas", "Separación de carriles", "Accesos a peajes"]),
    ("contencion", "barrera-de-seguridad", "Barrera de seguridad", "barrera",
     "Sistema continuo que contiene y redirige al vehículo.",
     "Barreras para bordes y separadores centrales. El nivel de contención se elige según el tránsito, la velocidad y lo que hay detrás de la barrera, con la ficha de ensayo del fabricante.",
     ["Separadores centrales", "Puentes", "Bordes con desnivel"]),
    ("contencion", "amortiguadores-de-impacto", "Amortiguadores de impacto", "amortiguador",
     "Absorben la energía de un choque frontal.",
     "Se instalan delante de puntos fijos que no se pueden retirar, como la nariz de una bifurcación o el inicio de un muro.",
     ["Bifurcaciones", "Casetas de peaje", "Inicio de barreras rígidas"]),
    ("contencion", "guardavias-metalicos", "Guardavías metálicos", "guardavia",
     "Viga ondulada de acero galvanizado sobre postes.",
     "Evitan que un vehículo salga de la calzada. Se entregan con vigas, postes, separadores, pernos y captafaros, y se instalan con el solape en el sentido del tránsito.",
     ["Curvas en ladera", "Accesos a puentes", "Protección de postes y equipos"]),
    ("contencion", "terminales-de-barrera", "Terminales de barrera", "terminal",
     "Remate seguro para el inicio y el final de una barrera.",
     "Un guardavía sin terminal puede ser más peligroso que no tener guardavía. Hay terminales abatidos, enterrados y con absorción de energía.",
     ["Inicio y fin de guardavías", "Accesos y retornos"]),
    ("seguridad", "senales-fotoluminiscentes", "Señales fotoluminiscentes", "salida",
     "Siguen visibles cuando se corta la luz.",
     "Rutas de evacuación, salidas, extintores y zonas seguras. El material acumula luz y la libera durante un corte de energía.",
     ["Edificios y oficinas", "Hospitales y colegios", "Plantas y almacenes"]),
    ("seguridad", "senales-iluminadas", "Señales con luz interna", "luminosa",
     "Cajas de luz para interiores y exteriores.",
     "Señales de una o dos caras con iluminación interna de bajo consumo, para puntos donde la señal debe verse a toda hora.",
     ["Salidas de emergencia", "Accesos a estacionamientos", "Pasillos largos"]),
    ("seguridad", "senales-de-seguridad", "Señales de seguridad", "seguridad",
     "Prohibición, advertencia, obligación y evacuación.",
     "Juegos completos por zona de trabajo, con el color y la forma que corresponde a cada mensaje. Se fabrican en vinilo, PVC, aluminio o panel compuesto.",
     ["Talleres y plantas", "Locales de atención al público", "Obras"]),
    ("industrial", "senales-para-mineria", "Señales para minería", "mineria",
     "Señalización de gran formato para vías y frentes de trabajo.",
     "Señales de tránsito para vehículos pesados, paneles de control de accesos y señales de riesgo, con soportes reforzados para polvo, viento y altura.",
     ["Vías de acarreo", "Accesos y garitas", "Polvorines y talleres"]),
    ("industrial", "senales-para-tuberias", "Señales para tuberías", "tuberia",
     "Color, contenido y sentido del flujo en cada línea.",
     "Bandas y etiquetas que identifican qué lleva cada tubería y hacia dónde va. Se entregan por metro o cortadas según el recorrido.",
     ["Plantas de proceso", "Salas de bombas", "Redes contra incendio"]),
    ("industrial", "transporte-de-residuos", "Transporte de residuos peligrosos", "residuos",
     "Rombos y placas para vehículos y contenedores.",
     "Rombos de riesgo, números de identificación y placas para camiones, cisternas y contenedores, en vinilo o en portarrombos intercambiable.",
     ["Camiones y cisternas", "Contenedores", "Almacenes de residuos"]),
    ("estacionamientos", "senales-de-orientacion", "Señales de orientación", "orientacion",
     "Guían de la entrada a la plaza y de la plaza a la salida.",
     "Flechas colgantes, identificación de niveles y zonas por color, altura máxima y salida peatonal.",
     ["Sótanos y edificios", "Centros comerciales", "Clínicas"]),
    ("estacionamientos", "topes-de-caucho", "Topes de caucho", "tope",
     "Marcan dónde debe detenerse el vehículo.",
     "Topes con franjas amarillas que protegen muros, jardines y otros vehículos. Se fijan con pernos al piso.",
     ["Plazas frente a muros", "Zonas de carga"]),
    ("estacionamientos", "reductores-de-velocidad", "Reductores de velocidad", "reductor",
     "Módulos de caucho que obligan a bajar la velocidad.",
     "Módulos unidos entre sí, con franjas y captafaros. Se instalan sin romper el pavimento y se pueden trasladar.",
     ["Ingresos y salidas", "Cruces peatonales internos", "Condominios"]),
    ("estacionamientos", "protectores-de-columna", "Protectores de columna", "columna",
     "Esquineros que evitan golpes y raspones.",
     "Perfiles de caucho con franjas de alto contraste para columnas y esquinas de muro.",
     ["Sótanos", "Rampas", "Almacenes"]),
    ("estacionamientos", "bolardos", "Bolardos flexibles", "bolardo",
     "Separan zonas y vuelven a su posición tras un roce.",
     "Postes flexibles con bandas retrorreflectivas para delimitar carriles, veredas y accesos.",
     ["Separación de carriles", "Zonas peatonales", "Ciclovías"]),
    ("estacionamientos", "espejos-convexos", "Espejos convexos", "espejo",
     "Dan visibilidad en curvas y salidas ciegas.",
     "Espejos para interior y exterior con soporte orientable para pared o poste. El diámetro se elige según la distancia desde la que se mira.",
     ["Salidas de cochera", "Cruces en almacén", "Rampas"]),
]

# Dirección, título, dibujo, días desde hoy, resumen y texto. «## » abre un subtítulo.
ARTICLES: list[tuple[str, str, str, int, str, str]] = [
    ("que-dicen-los-colores", "Qué dice el color de una señal antes de leerla", "preventiva", 9,
     "Rojo, amarillo, naranja, verde y azul no son decoración: cada uno adelanta el tipo de mensaje.",
     """A cierta velocidad, quien conduce reconoce el color y la forma de una señal antes que su texto. Por eso cada color se reserva para un tipo de mensaje.

## Rojo y blanco: obligan

Se usan en las señales reglamentarias. El octógono rojo solo significa pare; ninguna otra señal comparte esa forma, y así se reconoce incluso por detrás.

## Amarillo: avisa

Los rombos amarillos adelantan una condición de la vía: una curva, una pendiente, un cruce. No ordenan nada, dan tiempo para reaccionar.

## Naranja: es temporal

Indica obras o desvíos. Cuando el trabajo termina, la señal naranja se retira. Si se queda, la gente deja de creerle a las demás.

## Verde y azul: orientan

Los paneles de destino y los de servicios ayudan a decidir el recorrido con anticipación.

## Qué revisar en tu proyecto

Comprueba que cada color se use solo para su mensaje, que no haya señales contradictorias en el mismo punto y que las temporales tengan una fecha de retiro."""),
    ("retrorreflexion-explicada", "Retrorreflexión: por qué una señal se ve de noche sin tener luz", "tacha", 23,
     "La lámina devuelve la luz de los faros hacia quien conduce. Con el tiempo pierde esa capacidad, y a simple vista cuesta notarlo.",
     """Una superficie común dispersa la luz en todas las direcciones. Una lámina retrorreflectiva la devuelve casi por el mismo camino por el que llegó: desde el faro hasta los ojos de quien conduce.

## De qué depende

Del tipo de lámina, del ángulo en que está instalada la señal, de la suciedad y de los años que lleva al sol. Dos señales que de día se ven iguales pueden comportarse muy distinto de noche.

## Cómo se mide

Con un retrorreflectómetro, un equipo que se apoya sobre la señal y mide cuánta luz devuelve. La medición se compara con el valor mínimo que pide la norma aplicable a esa lámina y a ese color.

## Cuándo conviene medir

Al recibir una instalación nueva, antes de vencer la garantía del material y en cada inspección programada. Con las mediciones ordenadas se cambia solo lo que hace falta."""),
    ("antes-de-pedir-senales", "Seis datos que conviene tener antes de pedir señales", "informativa", 41,
     "Con esta información una cotización sale más rápido y sin cambios de última hora.",
     """Muchas cotizaciones se demoran porque falta un dato que solo conoce quien está en la obra. Estos seis resuelven la mayoría de las dudas.

## 1. Lista y cantidades

El código o el mensaje de cada señal, y cuántas de cada una.

## 2. Medidas o velocidad de la vía

Si no tienes las medidas, la velocidad ayuda a proponerlas.

## 3. Dónde se instalan

Tierra, concreto, pared o estructura existente. De eso depende el poste y el anclaje.

## 4. Material y lámina

Si el expediente técnico los define, adjunta esa página. Si no, cuenta cuánto tiempo deben durar y en qué clima.

## 5. Artes y logotipos

Los paneles con marca necesitan el archivo original y la aprobación de quien es responsable de esa marca.

## 6. Fecha en obra

La fecha en que las señales deben estar en el sitio, no la fecha en que deben salir de la planta."""),
    ("guardavias-sin-terminal", "Un guardavía no termina en la última viga", "guardavia", 62,
     "El inicio y el final son los puntos más delicados de una barrera. Qué mirar al recibir la instalación.",
     """Una barrera metálica funciona como un conjunto: vigas, postes, separadores, pernos y terminales. Si falta una pieza, cambia la forma en que responde a un impacto.

## El terminal

El extremo expuesto de una viga puede penetrar en un vehículo. Por eso la barrera se remata con un terminal abatido, enterrado o con absorción de energía.

## El solape

Las vigas se montan de modo que el borde libre quede a favor del sentido del tránsito. Al revés, un roce puede engancharlas.

## Lista para la recepción

Altura uniforme, postes a plomo, todos los pernos colocados, captafaros visibles, terminales instalados y separación suficiente entre la barrera y el obstáculo que protege."""),
]

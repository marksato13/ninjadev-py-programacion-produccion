"""Qué se puede permitir. Quién lo tiene se guarda en la base y se cambia desde Ajustes."""

PERMISSIONS: dict[str, tuple[str, str]] = {
    "produccion.ver": ("Producción", "Ver el programa, la hoja y el avance"),
    "produccion.editar": ("Producción", "Registrar pedidos, repartir personas y anotar avance"),
    "produccion.aprobar": ("Producción", "Fijar prioridades, plantilla, feriados y reglas del correo"),
    "ventas.ver": ("Ventas", "Ver clientes, solicitudes y cotizaciones"),
    "ventas.editar": ("Ventas", "Atender solicitudes y cotizar"),
    "almacen.ver": ("Almacén", "Ver materiales y existencias"),
    "almacen.editar": ("Almacén", "Registrar entradas, salidas y reservas"),
    "compras.ver": ("Compras", "Ver requerimientos, órdenes y proveedores"),
    "compras.pedir": ("Compras", "Pedir materiales"),
    "compras.editar": ("Compras", "Emitir órdenes y registrar lo recibido"),
    "calidad.ver": ("Calidad", "Ver inspecciones y no conformidades"),
    "calidad.editar": ("Calidad", "Inspeccionar y cerrar no conformidades"),
    "instalaciones.ver": ("Despacho e instalación", "Ver despachos y obras"),
    "instalaciones.editar": ("Despacho e instalación", "Programar despachos, cuadrillas y obras"),
    "mantenimiento.ver": ("Mantenimiento", "Ver máquinas y sus órdenes"),
    "mantenimiento.editar": ("Mantenimiento", "Programar y cerrar órdenes de mantenimiento"),
    "gerencia.ver": ("Gerencia", "Ver los indicadores de todas las áreas"),
    "web.editar": ("Web pública", "Publicar productos y artículos"),
    "cuentas.editar": ("Cuentas", "Crear cuentas y decidir qué puede hacer cada cargo"),
}

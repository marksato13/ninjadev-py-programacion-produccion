# ADR 0003: todas las áreas y una web pública en el mismo sistema

**Fecha:** 2026-12-30. **Estado:** aceptado por Mark. Completa el [ADR 0002](0002-arquitectura.md), que ya preveía sumar áreas como módulos.

Es una **propuesta de producto con datos inventados**. La persona cliente no la ha pedido ni validado, y no cambia sus requisitos ([`01-requisitos.md`](../01-requisitos.md)) ni responde sus preguntas abiertas.

## Decisión

Sigue siendo un solo sistema con una base. Cada área entra como módulo, con sus tablas, sus rutas y sus permisos.

```mermaid
flowchart LR
  W["Web pública"] -->|solicitud| V["Ventas"]
  V -->|cotización aceptada| P["Planificación"]
  P --> F["Producción"]
  F --> C["Calidad"]
  C -->|aprobado| D["Despacho e instalación"]
  F -->|falta material| A["Almacén"]
  A -->|requerimiento| O["Compras"]
  O -->|recepción| A
  M["Mantenimiento"] -.->|máquinas| F
  G["Gerencia"] -.->|indicadores de todas| V
```

| Parte | Dónde |
|---|---|
| Web pública | `/`, sin sesión |
| Sistema interno | `/sistema`, con sesión. Las direcciones anteriores redirigen |
| Rutas de la API | `backend/app/api/rutas/<área>.py` |
| Datos y reglas | `backend/app/modules/<área>/` |

## Permisos

- Un cargo tiene permisos y una cuenta tiene un cargo. Los permisos se guardan en la base y se cambian en Ajustes, sin tocar el código. La lista de los que existen está en `backend/app/modules/cuentas/permisos.py`.
- El servidor los comprueba en cada petición. El menú solo oculta lo que no se puede abrir.
- Supervisión y planificación conservan lo que podían hacer. Lo que trae cada cargo nuevo es una propuesta.
- El registro de cambios lleva el área: cada persona lee solo el de las áreas que ve.

## Versión del programa

`version` sube solo con los cambios de producción; si no, una venta obligaría a repetir una reprogramación a medias. `pulse` sube con cualquier cambio y es lo que refresca las listas de las demás áreas. Solo se deshacen los cambios de producción: en las demás áreas se corrige con otro movimiento, que queda anotado.

## Fuera

Facturación y contabilidad: la empresa ya tiene su ERP. Enviar correos o mensajes. Pagos.

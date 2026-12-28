# CODIA POS · Fase 1 — Modelo de datos propuesto

**Versión:** 1.1 (propuesta Gate A.2) · **Fecha:** 2026-12-28
**Importante:** este documento es diseño. **No se ejecuta SQL ni migración** en Gate A/A.1/A.2.

> **A.2:** en Fase 1 este modelo se implementa como archivos JSON server-side gestionados por la capa de repositorios (ver [`CODIA_POS_FASE1_PERSISTENCIA_JSON.md`](./CODIA_POS_FASE1_PERSISTENCIA_JSON.md)). El DDL Postgres se refinará en el Sprint 6 por ingeniería inversa sobre los flujos ya probados.

## 1. Convenciones

- Base: PostgreSQL / Supabase, UUID v7 por entidad.
- Importes en **centavos enteros** (`integer`). Precios `snapshotted` en líneas de pedido.
- Todas las tablas llevan `empresa_id` (tenancy), `created_at`, `updated_at` y `created_by`.
- Auditoría: `audit_log` registra acciones sensibles (descuento, cancelación, cambio de precio, cambio de rol).
- RLS: toda lectura/escritura filtra por `empresa_id` del JWT y por rol.
- Claves idempotentes: `(empresa_id, operation_key)` única para operaciones con efectos.

## 2. Diagrama ER

```mermaid
erDiagram
  empresa ||--o{ sucursal : ""
  sucursal ||--o{ area : ""
  area ||--o{ mesa : ""
  sucursal ||--o{ empleado : ""
  empleado ||--o{ user_profile : ""
  user_profile }o--|| rol : ""
  sucursal ||--o{ turno_caja : ""
  empleado ||--o{ turno_caja : ""
  sucursal ||--o{ categoria : ""
  categoria ||--o{ producto : ""
  producto ||--o{ variante : ""
  producto ||--o{ extra : ""
  sucursal ||--o{ pedido : ""
  mesa ||--o{ pedido : ""
  pedido ||--o{ pedido_linea : ""
  pedido ||--o{ comanda : ""
  comanda ||--o{ comanda_linea : ""
  pedido ||--o{ pago : ""
  pago ||--o{ movimiento_caja : ""
  pedido ||--o{ devolucion : ""
  sucursal ||--o{ impresora : ""
  impresora ||--o{ comanda : ""
  empresa ||--o{ audit_log : ""
```

## 3. Tablas núcleo (resumen)

### 3.1 Identidad y catálogo de personas
- `empresa (id, nombre, zona_horaria='America/Mexico_City')`
- `sucursal (id, empresa_id, nombre, activa)`
- `rol (code pk)`: `administrador | caja | mesero`
- `empleado (id, empresa_id, sucursal_id, nombre, estado, pin_hash)`
- `user_profile (id, empleado_id, auth_user_id, rol_code)` — relación con Supabase Auth

### 3.2 Áreas, mesas, catálogo
- `area (id, sucursal_id, nombre, activa, orden)`
- `mesa (id, area_id, nombre, activa)` — unique `(area_id, nombre)` opcional, identidad por id
- `categoria (id, sucursal_id, nombre, orden, activa)`
- `producto (id, categoria_id, nombre, sku, activo)`
- `producto_precio (id, producto_id, importe_centavos, vigente_desde, vigente_hasta)` — snapshot histórico; se resuelve por `vigente_desde` ≤ `pedido_linea.created_at`
- `variante (id, producto_id, nombre, activa)`
- `variante_precio (id, variante_id, importe_centavos|delta_centavos, vigente_desde, vigente_hasta)` — historia de precios por variante
- `extra (id, producto_id, nombre, activa)`
- `extra_precio (id, extra_id, delta_centavos, vigente_desde, vigente_hasta)` — historia de precios de extras
- `impuesto (id, sucursal_id, nombre, tasa_bp, modo in [incluido|agregado], vigente_desde, vigente_hasta)` — en Fase 1 el precio final al cliente es el publicado (`incluido`); la columna permite registrar la tasa aplicada sin cambiar el precio visible. CFDI queda fuera de Fase 1.
- `producto_insumo (producto_id, insumo_id, cantidad)` — control de inventario básico

### 3.3 Caja física, turnos y movimientos (ampliado A.1)
- `caja_fisica (id, sucursal_id, nombre, dispositivo_id?, activa)` — representa la estación de cobro (dispositivo/puesto). Pagos y turnos la referencian.
- `turno_caja (id, caja_fisica_id, empleado_id, apertura_ts, fondo_inicial_centavos, cierre_ts, efectivo_contado_centavos, diferencia_centavos, estado in [abierto|cerrado])` — un turno abierto por `(caja_fisica, empleado)`.
- `movimiento_caja (id, turno_id, tipo in [venta|entrada|retiro|devolucion|redondeo], importe_centavos, pago_id?, devolucion_id?, motivo?, autorizado_por?, created_at)`
- Regla: todo `pago` y toda `devolucion` enlazan a `turno_caja` y generan `movimiento_caja` en la misma transacción.

### 3.4 Pedidos y comandas (separados)
- `pedido (id, empresa_id, sucursal_id, folio, canal in [mostrador|para_llevar|mesa], mesa_id?, estado_op, estado_fin, total_centavos, abierto_ts, cerrado_ts, version, operation_key, created_by)`
  - `estado_op`: `borrador|abierto|en_preparacion|listo|entregado|cerrado|cancelado`
  - `estado_fin` derivado: `pendiente|pago_parcial|pagado|reembolsado_parcial|reembolsado_total|sin_cobro`
  - `operation_key` única por `(empresa_id, operation_key)` — idempotencia
- `pedido_linea (id, pedido_id, producto_id, variante_id?, cantidad, precio_base_centavos_snapshot, delta_variante_centavos_snapshot, delta_extras_centavos_snapshot, descuento_centavos_snapshot, importe_unitario_centavos, nota, extras_json, origen_comanda_id, estado_linea, autorizacion_id?)` — **todos los campos `_snapshot` se congelan al momento de la línea y jamás se recalculan cuando se publican nuevos precios o promociones**. Promociones aplicadas se preservan en una tabla hija `pedido_linea_promocion` con el id y la versión de la promoción usada.
- `comanda (id, pedido_id, impresora_id?, estacion, emitida_ts)` — una comanda por envío
- `comanda_linea (id, comanda_id, pedido_linea_id, delta_cantidad, motivo?)` — permite enviar sólo lo nuevo o cancelaciones

### 3.5 Pagos, recibos y devoluciones (ampliado A.1)
- `pago (id, pedido_id, turno_id, caja_fisica_id, importe_total_centavos, operation_key, aplicado_ts, aplicado_por, estado in [aplicado|anulado])` — `operation_key` es **perpetua**: cualquier reintento, incluso días después, devuelve el mismo `pago`. No hay TTL.
- `pago_parte (id, pago_id, metodo in [efectivo|tarjeta_externa|transferencia], importe_centavos, referencia_externa?, ultimos4?, propina_centavos)` — desglose obligatorio: un pago con método "mixto" se representa como varias filas `pago_parte`; un cobro simple es una sola fila. Nunca se almacena PAN/CVV.
- `recibo (id, pago_id, folio, formato in [ticket|pdf|a4], impreso_ts?, reimpresiones_count, snapshot_pedido_json, snapshot_pago_json)` — cada emisión queda ligada a un `pago` único; las reimpresiones no generan ventas nuevas.
- `devolucion (id, pedido_id, pago_id_original, importe_centavos, motivo, autorizado_por, aplicado_ts, operation_key)` — toda devolución referencia el `pago` original. Totales: Σ `devolucion.importe` ≤ `pago.importe_total`.
- `devolucion_parte (id, devolucion_id, pago_parte_id, importe_centavos)` — desglose por medio original devuelto.

### 3.6 Auditoría
- `audit_log (id, empresa_id, actor_id, entidad, entidad_id, accion, payload_json, motivo?, ts)`

## 4. Invariantes (actualizados A.1)

1. `SUM(pedido_linea.cantidad * importe_unitario) + ajustes = pedido.total_centavos` tras cada transacción.
2. `SUM(pago.importe_total) ≤ pedido.total` hasta derivar `pagado`; nunca sobrepagar sin movimiento compensatorio.
3. `pedido.estado_op = 'cerrado'` requiere **simultáneamente** entrega confirmada y saldo = 0. Un pedido pagado y no entregado **no** cierra. Solo al cerrar se libera la mesa (`pedido.mesa_id` desreferenciable).
4. `operation_key` es única por empresa y **perpetua**. No hay TTL. Cualquier reintento (aunque llegue horas o días después) devuelve el mismo registro.
5. No existe borrado físico de ventas; cualquier anulación genera `devolucion` + `devolucion_parte` + `movimiento_caja` compensatorio ligados al `pago` original.
6. `turno_caja.cierre_ts` solo se puede setear si **no** existen pedidos de esa `caja_fisica` en estado `abierto`, `en_preparacion` o `listo`.
7. Precios y promociones **nunca** se recalculan sobre líneas ya existentes. `producto_precio.vigente_hasta IS NULL` ≤ 1 por producto; nuevos precios abren un registro nuevo y cierran el anterior.
8. RLS obligatoria por `empresa_id` **y** `sucursal_id` del JWT. Toda escritura pasa por RPC SECURITY DEFINER que valida rol, pertenencia y existencia del `turno_caja` cuando corresponda. Un usuario de empresa A nunca puede leer o escribir sobre datos de empresa B, aunque intente por URL directa.
9. Un `pago` y sus `pago_parte` se insertan en una única transacción; `SUM(pago_parte.importe) = pago.importe_total`.
10. Las propinas, cuando aplican, viven en `pago_parte.propina_centavos` y no se suman a ventas de productos en reportes.

## 5. Transacciones críticas (atómicas, actualizadas A.1)

- **Enviar comanda:** inserta `comanda` + `comanda_linea[]`, actualiza `pedido_linea.origen_comanda_id`, cambia `pedido.estado_op` si corresponde. **Reserva inventario** (ver §6).
- **Aplicar pago:** inserta `pago` + `pago_parte[]` + `movimiento_caja`, recalcula `pedido.estado_fin`. Cerrar queda condicionado a entrega.
- **Marcar entregado:** valida transición desde `Listo`; no libera mesa por sí solo.
- **Cerrar pedido:** verifica entrega confirmada **y** saldo 0; marca `cerrado`, libera mesa.
- **Cancelar línea ya enviada:** inserta `comanda_linea` con `delta_cantidad<0`, requiere motivo y autorización, libera reserva de inventario.
- **Preparar línea:** consume inventario reservado, emite `movimiento_inventario` tipo `consumo`.
- **Devolución:** inserta `devolucion` + `devolucion_parte[]` + `movimiento_caja`; nunca excede el `pago` original.
- **Cierre de turno:** suma movimientos de la `caja_fisica`, calcula diferencia, bloquea nuevas operaciones sobre ese turno y requiere ausencia de pedidos vivos de esa caja.

## 6. Riesgos y mitigación

| Riesgo | Mitigación |
|---|---|
| Doble clic / reintento de cobro | `operation_key` único; cliente envía mismo valor en reintento |
| Precio alterado en navegador | `pedido.total` recalculado en servidor con `producto_precio` vigente |
| Dos cajas sobre mismo pedido | `pedido.version` bump + `SELECT FOR UPDATE` en RPC |
| Impresora falla | `comanda` existe aun si impresión falla; reintento no duplica venta |
| Pérdida de sesión | `pedido_linea` persistido tras cada acción; cliente no pierde datos no confirmados |
| Inventario negativo | Reserva al enviar comanda; decisión política pendiente (ver Resumen) |

## 6. Inventario (A.1 — política confirmada)

- Al **Enviar comanda**: se **reserva** stock de insumos de cada línea (campo `reservado` en `insumo_stock`).
- Al **Marcar línea en preparación / lista**: se **consume** (baja efectiva + `movimiento_inventario` tipo `consumo_venta`).
- Las **mermas** se registran como `movimiento_inventario` tipo `merma` con motivo y autorización.
- Cancelar línea antes de consumir libera la reserva. Cancelar después registra una merma con motivo.
- La política específica por categoría (p. ej. productos no almacenables) requiere validación con el negocio antes de implementar.

## 7. Pendientes de política antes de migrar

- Política fina de descuentos por producto o monto máximo sin segunda autorización.
- Tasas específicas de impuestos y ejemplos reales por sucursal.
- Modelo y protocolo de impresora/terminal reales (validar con cliente).
- Reglas de reemisión de recibo a solicitud del cliente.
- Multi-cuenta por mesa (postergada a Later).
- Offline completo (postergada a Later).

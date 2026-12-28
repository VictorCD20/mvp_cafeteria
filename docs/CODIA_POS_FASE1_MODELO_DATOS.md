# CODIA POS · Fase 1 — Modelo de datos propuesto

**Versión:** 1.0 (propuesta Gate A) · **Fecha:** 2026-12-28
**Importante:** este documento es diseño. **No se ejecuta SQL ni migración** en Gate A.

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
- `producto_precio (id, producto_id, importe_centavos, vigente_desde, vigente_hasta)` — snapshot histórico
- `variante (id, producto_id, nombre, delta_centavos)`
- `extra (id, producto_id, nombre, delta_centavos)`
- `producto_insumo (producto_id, insumo_id, cantidad)` — control de inventario básico

### 3.3 Turnos de caja
- `turno_caja (id, sucursal_id, empleado_id, apertura_ts, fondo_inicial_centavos, cierre_ts, efectivo_contado_centavos, diferencia_centavos)` — un turno abierto por empleado-sucursal.
- `movimiento_caja (id, turno_id, tipo in [venta|entrada|retiro|devolucion], importe_centavos, pago_id?, motivo?, autorizado_por?)`

### 3.4 Pedidos y comandas (separados)
- `pedido (id, empresa_id, sucursal_id, folio, canal in [mostrador|para_llevar|mesa], mesa_id?, estado_op, estado_fin, total_centavos, abierto_ts, cerrado_ts, version, operation_key, created_by)`
  - `estado_op`: `borrador|abierto|en_preparacion|listo|entregado|cerrado|cancelado`
  - `estado_fin` derivado: `pendiente|pago_parcial|pagado|reembolsado_parcial|reembolsado_total|sin_cobro`
  - `operation_key` única por `(empresa_id, operation_key)` — idempotencia
- `pedido_linea (id, pedido_id, producto_id, variante_id?, cantidad, importe_unitario_centavos, nota, extras_json, origen_comanda_id, estado_linea, autorizacion_id?)`
- `comanda (id, pedido_id, impresora_id?, estacion, emitida_ts)` — una comanda por envío
- `comanda_linea (id, comanda_id, pedido_linea_id, delta_cantidad, motivo?)` — permite enviar sólo lo nuevo o cancelaciones

### 3.5 Pagos y devoluciones
- `pago (id, pedido_id, turno_id, metodo in [efectivo|tarjeta_externa|transferencia|mixto], importe_centavos, referencia_externa?, operation_key, aplicado_ts)`
- `devolucion (id, pedido_id, importe_centavos, motivo, autorizado_por, aplicado_ts)`

### 3.6 Auditoría
- `audit_log (id, empresa_id, actor_id, entidad, entidad_id, accion, payload_json, motivo?, ts)`

## 4. Invariantes

1. `SUM(pedido_linea.cantidad * importe_unitario) + ajustes = pedido.total_centavos` tras cada transacción.
2. `SUM(pago.importe) ≤ pedido.total` hasta derivar `pagado`; nunca sobrepagar sin movimiento compensatorio.
3. Un pedido con `estado_op='cerrado'` libera la mesa (`pedido.mesa_id` desreferenciable); mesa reaparece en disponibles.
4. `operation_key` es única por empresa; cualquier reintento devuelve el mismo registro.
5. No existe borrado físico de ventas; cualquier anulación genera `devolucion` y `movimiento_caja` compensatorio.
6. `turno_caja.cierre_ts` solo se puede setear si no hay pedidos vivos de ese turno.
7. `producto_precio.vigente_hasta IS NULL` ≤ 1 por producto; cambios de precio se historizan.
8. Enforcement: todas las escrituras pasan por funciones SECURITY DEFINER o RPCs que validan rol y pertenencia.

## 5. Transacciones críticas (atómicas)

- **Enviar comanda:** inserta `comanda` + `comanda_linea[]`, actualiza `pedido_linea.origen_comanda_id`, cambia `pedido.estado_op` si corresponde.
- **Aplicar pago:** inserta `pago` + `movimiento_caja`, recalcula `pedido.estado_fin`, si saldo = 0 habilita cerrar.
- **Cerrar pedido:** verifica saldo 0 y estado ∈ {entregado, abierto para mostrador}; marca `cerrado`, libera mesa.
- **Cancelar línea ya enviada:** inserta `comanda_linea` con `delta_cantidad<0`, requiere motivo y autorización.
- **Cierre de turno:** suma movimientos, calcula diferencia, bloquea nuevas operaciones sobre ese turno.

## 6. Riesgos y mitigación

| Riesgo | Mitigación |
|---|---|
| Doble clic / reintento de cobro | `operation_key` único; cliente envía mismo valor en reintento |
| Precio alterado en navegador | `pedido.total` recalculado en servidor con `producto_precio` vigente |
| Dos cajas sobre mismo pedido | `pedido.version` bump + `SELECT FOR UPDATE` en RPC |
| Impresora falla | `comanda` existe aun si impresión falla; reintento no duplica venta |
| Pérdida de sesión | `pedido_linea` persistido tras cada acción; cliente no pierde datos no confirmados |
| Inventario negativo | Reserva al enviar comanda; decisión política pendiente (ver Resumen) |

## 7. Pendientes de política antes de migrar

- Reserva vs. consumo de inventario al enviar comanda.
- Política de descuentos (quién, cuánto, con qué motivo).
- Retenciones y manejo de propinas (si aplica).
- Reglas de impuestos efectivas (si el negocio emite CFDI en otra fase).
- Offline tolerado por caja (si existe).
- Múltiples cuentas por mesa.

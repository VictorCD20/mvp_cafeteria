# CODIA POS · Fase 1 — Gate A.1 (correcciones documentales)

**Fecha:** 2026-12-28 · **Rama:** `proyecto` · **Estado:** Gate A aprobado con observaciones; Gate B sigue pendiente.

Este documento resume las correcciones aplicadas sobre los entregables del commit `c222aff`, siguiendo la revisión de Víctor. No se ha modificado código ni `main`.

## 1. Cambios por observación

### O1 · Mostrador: pagar no cierra el pedido
- **Afectado:** `CODIA_POS_FASE1_ESPECIFICACION_OPERATIVA.md` §3.1.
- **Cambio:** se eliminó la transición `Abierto → Cerrado` del mostrador. El estado `Cerrado` requiere **entrega confirmada y saldo 0** en todos los canales.

### O2 · `operation_key` sin TTL
- **Afectado:** `CODIA_POS_FASE1_ESPECIFICACION_OPERATIVA.md` §7, `CODIA_POS_FASE1_MODELO_DATOS.md` §4.
- **Cambio:** la clave idempotente se declara **perpetua**. Cualquier reintento (segundos, horas o días después) devuelve el mismo registro de pago.

### O3 · Modelo de datos ampliado: caja, mixto, recibo, devolución
- **Afectado:** `CODIA_POS_FASE1_MODELO_DATOS.md` §3.3, §3.5, §4, §5.
- **Cambios:**
  - Nueva entidad `caja_fisica` (dispositivo/puesto físico). `turno_caja` y `pago` la referencian.
  - `pago` se divide en encabezado + `pago_parte` (desglose obligatorio por medio de pago, con propina separada).
  - Nueva entidad `recibo` con contador de reimpresiones y snapshots.
  - `devolucion` enlaza al `pago_id_original` + `devolucion_parte` desglosada por medio devuelto.
  - `movimiento_caja` incluye `devolucion_id` y vive dentro de una sola transacción por operación.
  - Nuevos invariantes 3, 4, 5, 6, 8, 9, 10.

### O4 · `quoteSale` sin recálculo retroactivo
- **Afectado:** `CODIA_POS_FASE1_MODELO_DATOS.md` §3.2, §3.4, §4.
- **Cambios:**
  - `producto_precio`, `variante_precio`, `extra_precio` historizados por vigencia.
  - `pedido_linea` guarda snapshots (`precio_base_centavos_snapshot`, `delta_variante_centavos_snapshot`, `delta_extras_centavos_snapshot`, `descuento_centavos_snapshot`).
  - Promociones aplicadas se preservan en `pedido_linea_promocion` con el id y versión usados.
  - Nuevo invariante: los precios y promociones **nunca se recalculan** sobre líneas existentes.

### O5 · Rutas antiguas y aislamiento multi-tenant blindados
- **Afectado:** `CODIA_POS_FASE1_AUDITORIA_MVP.md` §4, `CODIA_POS_FASE1_MODELO_DATOS.md` §4.8, `CODIA_POS_FASE1_BACKLOG.md` REQ-26 + SB1-07.
- **Cambios:**
  - Retirar de la navegación **no** sustituye seguridad: se añade middleware/guard server-side y RLS por `empresa_id` y `sucursal_id`.
  - Nuevo requisito REQ-26 y tarea SB1-07 cubren el aislamiento inter-empresa/sucursal.

### O6 · Inconsistencias menores alineadas
- Navegación: Caja y Admin cobran; el Mesero solo solicita cuenta (`CODIA_POS_FASE1_ESPECIFICACION_OPERATIVA.md` §2.2).
- Cierre de turno: no admite pedidos vivos de la caja (§6.9 + invariante 6).
- Offline: §9.1 documenta política mínima (borradores, bloqueo de cobro, reconciliación).
- Botón "Cobrar": error ya no libera idempotencia en 60s.

## 2. Respuestas a las 8 preguntas, incorporadas

| # | Pregunta | Decisión aplicada |
|---|---|---|
| 1 | Cobros | Solo Caja y Admin; Mesero solicita cuenta. Sin flag opcional. |
| 2 | Inventario | Reservar al enviar comanda, consumir al preparar, registrar mermas (modelo §6). |
| 3 | Descuentos | Admin autoriza excepciones con motivo; promociones preconfiguradas y aplicadas por servidor. |
| 4 | Mesas | Una cuenta activa por mesa en Fase 1. Multi-cuenta → Later. |
| 5 | Offline | Política mínima documentada (§9.1 spec). Offline completo → Later. |
| 6 | Impuestos | Precios finales publicados, `impuesto` incluido registrable sin cambiar visible. Propinas separadas. CFDI → fase posterior. |
| 7 | Hardware | Impresión configurable; validar modelos reales con cliente antes de prometer compatibilidad. |
| 8 | Piloto | Solo datos ficticios en entorno de prueba separado. |

## 3. Erratas corregidas en la auditoría

- **E1:** `src/context/ModuleStateContext.tsx` **sí se utiliza** en `src/app/layout.tsx:4,32-34`. No está sin uso. Candidato eliminado de la §6 de la auditoría y marcado como erratum.
- **E2:** El orquestador `VictorCD20/orquestador_victor` es **privado**, no público. Requiere credenciales. Corregido en `CODIA_POS_FASE1_SKILLS_INVENTARIO.md` §3.
- **Confirmación:** no se elimina ningún componente en Gate A ni A.1. Los módulos marcados "D" se retiran únicamente del menú operativo.

## 4. Skills consolidadas

- Las tres propuestas iniciales se **consolidan en una sola**: `codia-pos-operational` (`CODIA_POS_FASE1_SKILLS_INVENTARIO.md` §4.1).
- Para accesibilidad y UX táctil se **reutilizan** skills existentes del catálogo (`design-skills:*`).
- `pos-permissions-matrix` y `touch-ui-safe-defaults` quedan retiradas.

## 5. Estado de gates

- **Gate A:** aprobado con observaciones (commit `c222aff`).
- **Gate A.1:** entregado en este commit. Correcciones documentales aplicadas.
- **Gate B · Sprint 1:** sigue pendiente de autorización expresa de Víctor y Kevin. No se iniciará implementación hasta recibirla.

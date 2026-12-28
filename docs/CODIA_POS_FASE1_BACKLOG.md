# CODIA POS · Fase 1 — Backlog, pruebas y plan de sprints

**Versión:** 1.0 (propuesta Gate A) · **Fecha:** 2026-12-28

Prioridades: **M** must, **S** should, **L** later. Estimación en ideal days (1 dev FT, sin bloqueos).

## 1. Requisitos ↔ pantallas ↔ casos de prueba

| ID | Requisito | Prioridad | Pantalla | Caso de prueba |
|---|---|---|---|---|
| REQ-01 | 3 roles exactos con enforcement API | M | Acceso, todas | T-01 Permisos cruzados: Mesero no puede abrir ruta `/cobro`; API responde 403 |
| REQ-02 | Admin configura áreas y mesas | M | `/admin/mesas` | T-02 Crear área, crear mesa, desactivar sin borrar historial |
| REQ-03 | Admin configura catálogo con snapshot de precio | M | `/admin/catalogo` | T-03 Cambiar precio no altera pedidos cerrados |
| REQ-04 | Caja abre turno con fondo inicial | M | `/caja/turno` | T-04 No se puede cobrar sin turno abierto |
| REQ-05 | Mesero/Caja crean pedido abierto por canal | M | `/pedido/:id` | T-05 Mostrador no exige mesa; Mesa exige selección |
| REQ-06 | Enviar comanda es idempotente | M | `/pedido/:id` | T-06 Reintento con misma clave devuelve mismo folio |
| REQ-07 | Agregar líneas a pedido ya enviado emite sólo diferencias | M | `/pedido/:id` | T-07 Segunda comanda contiene únicamente deltas |
| REQ-08 | Cancelación por línea con folio y motivo | M | `/pedido/:id` | T-08 Línea cancelada queda auditada; total recalcula |
| REQ-09 | Estados operativos y financieros separados | M | `/pedidos`, `/preparacion` | T-09 Pagado antes de entregar sigue abierto operativamente |
| REQ-10 | Mesa se libera solo al Cerrar o Cancelar | M | `/mesas` | T-10 Entregado sin pago mantiene la mesa ocupada |
| REQ-11 | Cobrar con método único o mixto | M | `/cobro/:pedidoId` | T-11 Pago mixto suma exactamente al total; cambio correcto |
| REQ-12 | Doble clic y reintento tardío no duplican cobro | M | `/cobro/:pedidoId` | T-12 Dos clics → 1 pago; reintento con misma `operation_key` horas después devuelve el mismo pago |
| REQ-13 | Dos cajas sobre mismo pedido | M | `/cobro/:pedidoId` | T-13 Una gana por versión; otra ve conflicto, no doble cobro |
| REQ-14 | Reimprimir no genera venta nueva | M | Historial | T-14 Reimpresión asociada al mismo folio |
| REQ-15 | Impresión fallida no revierte el cobro | M | `/cobro` | T-15 Impresora offline: venta queda, impresión reintenta |
| REQ-16 | Cierre de turno bloquea pedidos vivos | M | `/caja/cierre` | T-16 Cierre pide confirmar o terminar pendientes |
| REQ-17 | Auditoría de acciones sensibles | M | — | T-17 Descuento/cancelación/reembolso quedan en `audit_log` |
| REQ-18 | Indicador de red y manejo sin conexión | M | Global | T-18 Sin red: botones críticos no declaran éxito |
| REQ-19 | Pantalla preparación no pública | M | `/preparacion` | T-19 Acceso restringido por rol/red |
| REQ-20 | Hit targets 44 px y contraste AA | M | Todas | T-20 Axe AA sin errores; manual de teclado completo |
| REQ-21 | Solicitar cuenta como indicador operativo | M | `/mesas`, `/pedidos` | T-21 No cambia estado de pedido; Caja encuentra la orden |
| REQ-22 | Historial sin edición destructiva | M | Historial | T-22 No existe endpoint de borrado; devoluciones solamente |
| REQ-23 | Catálogo con variantes y extras | S | `/pedido/:id` | T-23 Variantes y extras suman delta en servidor |
| REQ-24 | Multi-cuenta por mesa | L | `/mesas` | T-24 Diseño documentado; implementación pospuesta |
| REQ-25 | Offline mínimo: borradores y recuperación | M | Global | T-25 Sin red se bloquean cobro/comanda; al reconectar se recuperan borradores y se reconcilian |
| REQ-26 | Aislamiento por empresa/sucursal (anti-tenant hopping) | M | API/RLS | T-26 Usuario de empresa A no puede leer/escribir datos de empresa B por URL directa |
| REQ-27 | Pago mixto desglosado | M | `/cobro/:pedidoId` | T-27 Σ `pago_parte.importe` = `pago.importe_total`; propina separada de venta |
| REQ-28 | Devolución vinculada al pago original | M | Historial | T-28 Devolución no excede importe del pago original y desglosa por medio |
| REQ-29 | Recibos y reimpresiones trazadas | M | Historial | T-29 Reimpresión no genera venta; queda en `recibo.reimpresiones_count` |
| REQ-30 | Inventario reservado al enviar, consumido al preparar | M | Backoffice + `/preparacion` | T-30 Cancelación libera reserva; cancelación después de consumir genera merma |

## 2. Backlog por sprint (Gate B, requiere aprobación)

> **Ajuste A.2 (2026-12-28):** Víctor confirmó que **todavía no hay Supabase**. Fase 1 implementa el POS con **persistencia local en JSON server-side**, detrás de una capa de repositorios con la misma superficie que tendrá la futura capa Postgres. Las reglas de permisos, auditoría, estados e idempotencia no cambian. Al cierre de cada sprint se verifica que los datos sobreviven a un reinicio del servidor. Supabase/Postgres queda para una fase posterior por ingeniería inversa de los datos y flujos probados. Detalle técnico en [`CODIA_POS_FASE1_PERSISTENCIA_JSON.md`](./CODIA_POS_FASE1_PERSISTENCIA_JSON.md).

### Sprint 1 · Fundaciones locales (M) — pendiente de autorización
- SB1-01 Partir `CodiaContext` en `AuthContext`, `CatalogContext`, `OrderContext`, `CashShiftContext` — 2d
- SB1-02 Introducir tipo `FaseUnoRole` y mapeo desde datos semilla; tipos heredados `@deprecated` — 1d
- SB1-03 **Capa de repositorios** (`EmpresaRepo`, `UserRepo`, `CatalogRepo`, `OrderRepo`, `PaymentRepo`, `CashShiftRepo`, `AuditRepo`) con contrato de dominio desacoplado del almacenamiento — 2d
- SB1-04 **Backend JSON server-side**: endpoints Next.js Route Handlers `/api/*` que leen y escriben archivos JSON versionados en `data/` (fuera del bundle), con escritura atómica (`write temp → fsync → rename`), lock por archivo, `schema_version` y migraciones hacia adelante — 3d
- SB1-05 RPC equivalentes a `quote_sale` (precios históricos, variantes, extras, sin recálculo), `enviar_comanda`, `aplicar_pago`, `marcar_entregado`, `cerrar_pedido`, `cerrar_turno`, `aplicar_devolucion` como funciones de aplicación encima de los repositorios — 4d
- SB1-06 Configuración mínima de Admin (áreas, mesas, catálogo, cajas físicas, impresoras) persistida en JSON — 3d
- SB1-07 Autenticación local (usuarios + PIN/hash en JSON, sesión por cookie firmada), middleware server-side de rol y aislamiento por `empresa_id`+`sucursal_id`; bloqueo de rutas retiradas — 2d
- SB1-08 Semillas ficticias (empresa, sucursal, 3 usuarios, 1 caja física) e **IDs estables** (UUID v7 persistido) — 0.5d
- SB1-09 **Verificación de persistencia:** suite que reinicia el servidor y confirma que pedidos, pagos, turnos y auditoría sobreviven — 1d

### Sprint 2 · Navegación por rol (M)
- SB2-01 `AppShell` + `RoleNav` + rutas por rol — 2d
- SB2-02 `/mesas` con estado por pedido (vía repos) — 2d
- SB2-03 `/pedidos` filtros y apertura — 2d
- SB2-04 Preparación en pantalla y envío a impresora configurada — 3d

### Sprint 3 · Máquina de estados (M)
- SB3-01 Estados operativos y financieros con transiciones blindadas en la capa de aplicación — 3d
- SB3-02 Comandas incrementales (deltas) — 2d
- SB3-03 Cancelación por línea con auditoría y reserva/liberación de inventario — 2d

### Sprint 4 · Cobros y cierre (M)
- SB4-01 Turnos y movimientos de caja — 2d
- SB4-02 Cobro total / parcial / mixto con `pago_parte` — 3d
- SB4-03 Recibos, reimpresión, devolución ligada al pago original — 2d
- SB4-04 Corte de caja sobre caja física — 2d

### Sprint 5 · Blindaje local (M)
- SB5-01 Pruebas de concurrencia sobre JSON (doble clic, dos cajas, reintento tardío con misma `operation_key`) — 2d
- SB5-02 Pruebas offline mínimas en cliente (borradores, bloqueo de cobro, reconciliación al reconectar) — 2d
- SB5-03 Responsive final (360, 768, 1280) — 2d
- SB5-04 Auditoría y logs persistidos — 1d
- SB5-05 Pruebas de aislamiento inter-empresa/sucursal (T-26) — 1d
- SB5-06 Piloto controlado con datos ficticios, entorno separado, backup y restauración de los JSON — 2d

### Sprint 6 · Ingeniería inversa a Postgres/Supabase (M, fase posterior)
- SB6-01 Exportar esquema JSON y volúmenes reales a un diccionario de datos (tablas, columnas, tipos, cardinalidad, invariantes observados) — 2d
- SB6-02 Refinar modelo Postgres a partir de los flujos probados (confirmar PK, FK, índices, enums, RLS) — 2d
- SB6-03 Script de migración idempotente JSON → Postgres (importador verificable) — 3d
- SB6-04 Reemplazar la capa de repositorios por su implementación Supabase sin cambiar la capa de aplicación; pruebas paralelas — 3d
- SB6-05 Corte de datos, verificación transaccional y aceptación del cliente — 1d

## 3. Estrategia de pruebas

| Capa | Herramienta propuesta | Qué cubre |
|---|---|---|
| Unitaria | `node --test` + `vitest` opcional | `quoteSale`, cálculo de cambio, transiciones de estado |
| Integración | Vitest + testcontainers / Supabase local | RPCs, idempotencia, concurrencia |
| E2E | Playwright | Flujos T-01 a T-22; viewport 360/768/1280 |
| Accesibilidad | `@axe-core/playwright` | WCAG 2.2 AA |
| Carga básica | k6 / Postman monitor | 50 pedidos simultáneos por sucursal |

Cada PR del Gate B debe reportar lint, typecheck, test, build y E2E con resultados reales; no se aceptan métricas inventadas.

## 4. Riesgos por sprint

- **Sprint 1:** sin backend actual, cualquier error de modelado requiere migración antes del piloto. Mitigar con revisión conjunta antes de aplicar SQL.
- **Sprint 2:** fragmentación del `CodiaContext` puede romper vistas demo. Mantener feature flag.
- **Sprint 3:** transiciones complejas; cubrir con máquina de estados pura (XState o enum + guard functions).
- **Sprint 4:** operaciones de dinero exigen revisión por dos pares y pruebas de concurrencia.
- **Sprint 5:** piloto solo con datos ficticios hasta el OK de Víctor/Kevin.

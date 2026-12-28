# CODIA POS · Fase 1 — Especificación operativa

**Versión:** 1.0 (propuesta Gate A) · **Rama:** `proyecto` · **Fecha:** 2026-12-28
**Alcance:** diseño funcional del personal (Admin, Caja, Mesero). Sin implementación.

---

## 1. Alcance y no-alcance

### En alcance
- Flujo de pedido abierto → preparación → entrega → cobro → cierre.
- 3 roles exactos: Administrador, Caja, Mesero.
- Configuración mínima de Administrador: áreas, mesas, categorías, productos, variantes, extras, usuarios, impresora/estación.
- Turnos y corte de caja de Caja.
- Comanda por pantalla y/o impresora configurable.

### Fuera de alcance
Dashboard global de dueño, inventario avanzado, lealtad/Wallet, checador, nómina, OCR/IA, CFDI, delivery, pago integrado, multi-sucursal avanzada. Se conservan como demo congelada.

---

## 2. Roles y matriz de permisos

### 2.1 Taxonomía propuesta

```ts
export type FaseUnoRole = 'administrador' | 'caja' | 'mesero';
```

El tipo heredado `UserRole` se marca `@deprecated` y se mapea 1:1 durante la migración de datos semilla.

### 2.2 Matriz rol × acción (enforcement obligatorio en UI **y** API/RLS)

| Acción | Admin | Caja | Mesero | Enforcement |
|---|---|---|---|---|
| Iniciar sesión | ✓ | ✓ | ✓ | API |
| Configurar áreas, mesas, catálogo, impresoras | ✓ | — | — | API + RLS |
| Crear/editar empleado | ✓ | — | — | API + RLS |
| Abrir turno de caja | ✓ | ✓ (propia) | — | API |
| Crear pedido abierto | ✓ | ✓ | ✓ | API |
| Agregar líneas, variantes, notas | ✓ | ✓ | ✓ | API |
| Enviar comanda a preparación | ✓ | ✓ | ✓ | API |
| Marcar línea/pedido listo o entregado | ✓ | ✓ | ✓ | API |
| Solicitar cuenta | ✓ | ✓ | ✓ | API |
| Registrar cobro / reimprimir recibo | ✓ | ✓ | ✗ (Mesero solo solicita cuenta) | API |
| Aplicar descuento excepcional | ✓ autoriza | Solicita | Solicita | API + auditoría |
| Aplicar promoción preconfigurada | ✓ configura | Automática | Automática | Motor en servidor |
| Cancelar pedido con cobro | ✓ | Solicita | Solicita | API + auditoría |
| Cerrar turno | ✓ | ✓ (su turno) | — | API |
| Reportes globales | ✓ | — | — | Fuera de Fase 1 |

> **A.1 — decisión confirmada por Víctor:** Solo Caja y Administrador cobran. El Mesero únicamente solicita cuenta. No se expone flag opcional en Fase 1.

---

## 3. Modelo de estados

### 3.1 Estado operativo del pedido

```mermaid
stateDiagram-v2
    [*] --> Borrador
    Borrador --> Abierto: Guardar
    Abierto --> EnPreparacion: Enviar comanda
    EnPreparacion --> Listo: Marcar listo
    Listo --> Entregado: Marcar entregado
    Entregado --> Cerrado: Pago total aplicado y entrega confirmada
    Abierto --> Cancelado: Cancelación autorizada
    EnPreparacion --> Cancelado: Cancelación autorizada
    Entregado --> Cancelado: Devolución autorizada
    Cerrado --> [*]
    Cancelado --> [*]
```

Reglas (corregidas en A.1):
- Ningún pedido pasa a **Cerrado** solo por estar pagado. Un pedido **mostrador** o **para llevar** que ya se cobró sigue abierto operativamente hasta que se marque **Entregado**.
- Un pedido **entregado** sigue abierto si no está cobrado.
- Un pedido **pagado** sigue en preparación / listo hasta que se entregue.
- La mesa (o el ticket mostrador) se libera **solo** al Cerrar o Cancelar.
- "Cuenta solicitada" es un indicador operativo, no un estado.

### 3.2 Estado financiero (derivado de movimientos, no de un botón)

```mermaid
stateDiagram-v2
    [*] --> Pendiente
    Pendiente --> PagoParcial: Pago < total
    Pendiente --> Pagado: Pago >= total
    PagoParcial --> Pagado: Pagos acumulados >= total
    Pagado --> ReembolsadoParcial: Devolución parcial
    Pagado --> ReembolsadoTotal: Devolución total
    Pendiente --> SinCobro: Cancelación sin cobro
```

---

## 4. Flujo por carriles (swimlane)

```mermaid
sequenceDiagram
    autonumber
    participant Admin
    participant Mesero
    participant Caja
    participant Prep as Pantalla Preparación
    participant Cliente

    Admin->>Admin: Configura áreas, mesas, catálogo, usuarios
    Mesero->>Mesero: Inicia sesión
    Caja->>Caja: Inicia sesión y abre turno (fondo inicial)
    Cliente->>Mesero: Hace pedido en mesa
    Mesero->>Mesero: Nuevo pedido · Selecciona mesa · Añade líneas
    Mesero->>Prep: Enviar comanda (folio N)
    Prep->>Prep: Marcar en preparación → listo
    Mesero->>Cliente: Entrega
    Mesero->>Caja: Solicitar cuenta
    Caja->>Caja: Cobrar (método, importes, cambio)
    Caja->>Cliente: Imprime recibo
    Caja->>Caja: Cerrar pedido → libera mesa
    Caja->>Caja: Corte de caja al fin del turno
```

---

## 5. Mapa de navegación por rol

```mermaid
flowchart LR
  subgraph Mesero
    M1[Inicio] --> M2[Mesas]
    M2 --> M3[Pedido]
    M3 --> M4[Preparación]
    M1 --> M5[Pedidos abiertos]
  end
  subgraph Caja
    C1[Inicio] --> C2[Nuevo pedido]
    C1 --> C3[Mesas]
    C1 --> C4[Pedidos abiertos]
    C1 --> C5[Caja/Turno]
    C1 --> C6[Historial]
  end
  subgraph Admin
    A1[Inicio] --> A2[Configuración]
    A2 --> A2a[Áreas y mesas]
    A2 --> A2b[Catálogo]
    A2 --> A2c[Usuarios]
    A2 --> A2d[Impresoras / estaciones]
    A1 --> A3[Reportes operativos minimos]
  end
```

El shell carga una u otra navegación según rol; nunca una unión visible.

---

## 6. Fichas de pantalla

Cada ficha contiene: objetivo, rol, ruta propuesta, datos, botones, estados y pruebas. Las rutas son propuestas; la implementación valida el nombre final.

### 6.1 Acceso (`/acceso`)
- **Objetivo:** autenticar empleado.
- **Roles:** Admin, Caja, Mesero.
- **Datos:** identificador y contraseña (o PIN para Caja/Mesero).
- **Botones:** Iniciar sesión · Recuperar acceso · Cerrar sesión.
- **Estados:** vacío, cargando, error de credenciales, bloqueo tras N intentos.
- **Pruebas:** usuario válido/invalido, bloqueo tras fallos, logout limpia estado.

### 6.2 Inicio operativo (`/`)
- **Objetivo:** resumen y accesos rápidos del turno.
- **Caja:** estado del turno, pendientes de cobro, mesas ocupadas, botón "Nuevo pedido".
- **Mesero:** mesas asignadas, pedidos propios abiertos, botón "Nuevo pedido".
- **Estados:** sin turno abierto (Caja), sin red (badge), sin pedidos.

### 6.3 Áreas y mesas (`/mesas`)
- **Objetivo:** ver y abrir pedidos por mesa.
- **Datos:** lista de áreas activas, mesas con estado (disponible / ocupada / cuenta solicitada / pago parcial).
- **Botones:** Filtrar área · Abrir mesa · Consultar pedido.
- **Reglas:** 1 pedido activo por mesa en Fase 1 (multi-cuenta pendiente de decisión).

### 6.4 Catálogo y carrito (`/pedido/:id`)
- **Objetivo:** construir el pedido.
- **Datos:** categorías, productos con precio snapshot, variantes, extras, notas.
- **Botones primarios:** Agregar · +/− cantidad · Variantes · Extras · Nota · Guardar · Enviar a preparación.
- **Reglas:**
  - "Enviar a preparación" sólo habilitado si existen líneas nuevas no enviadas.
  - Tras envío muestra folio, N° líneas enviadas y estado; reintento idempotente.
  - Agregar líneas a un pedido ya enviado emite únicamente las nuevas en la siguiente comanda.
- **Pruebas:** doble clic, reintento tras timeout, cancelación de línea con motivo.

### 6.5 Pedidos abiertos (`/pedidos`)
- **Objetivo:** ver y retomar pedidos activos.
- **Datos:** filtros por canal, estado, mesa y empleado.
- **Botones:** Abrir pedido · Añadir productos · Ver comanda · Solicitar cuenta.

### 6.6 Preparación (`/preparacion`)
- **Objetivo:** vista lectura/edición para producción.
- **Datos:** lista por estación, líneas con notas y cambios.
- **Botones (según permiso):** Marcar en preparación · Marcar listo · Marcar entregado · Reimprimir comanda.
- **Reglas:** pantalla accesible solo desde la red interna; no expuesta públicamente.

### 6.7 Cobro (`/cobro/:pedidoId`)
- **Objetivo:** registrar cobro.
- **Rol:** Caja.
- **Datos:** total recalculado en servidor, saldo pendiente.
- **Métodos:** Efectivo, Tarjeta externa, Transferencia verificada, Mixto / Parcial.
- **Botones:** Confirmar cobro · Imprimir ticket.
- **Reglas:**
  - Bloqueo de doble clic (idempotencia por clave de operación).
  - Pagos externos registran evidencia (últimos 4 dígitos, referencia); nunca PAN/CVV completos.
  - Entregar cambio solo con confirmación explícita.
- **Pruebas:** dos cajas sobre el mismo pedido, fallo de red después de confirmar, impresión fallida.

### 6.8 Historial (`/historial`)
- **Objetivo:** consultar ventas del turno (Caja) o propias (Mesero).
- **Botones:** Buscar folio · Ver detalle · Reimprimir (si permiso).
- **Regla:** nunca eliminar ventas; sólo movimientos compensatorios.

### 6.9 Cierre de turno (`/caja/cierre`)
- **Objetivo:** cuadrar fondo y confirmar corte de la **caja física** (dispositivo + usuario + fondo) a la que pertenece el turno.
- **Datos:** resumen por medio de pago (efectivo, tarjeta externa, transferencia, mixto desglosado), entradas y retiros, efectivo contado, diferencia.
- **Botones:** Confirmar corte · Reimprimir reporte.
- **Reglas (A.1):**
  - No se puede cerrar turno si existen pedidos **Abiertos**, **EnPreparacion** o **Listos** asociados a esa caja. Mostrar lista y bloquear hasta reasignar, entregar o cancelar con autorización.
  - Un pedido **Entregado y Cerrado** con cobro atribuido al turno es el único estado terminal admisible para cierre.
  - Las diferencias se preservan y auditan; no se compensan automáticamente.

### 6.10 Administración mínima (`/admin/*`)
Submódulos: áreas y mesas, catálogo (producto/variante/extra/precio), usuarios y perfiles, estaciones e impresoras, reglas de descuento aprobado.

---

## 7. Matriz de botones y estados

| Botón | Habilitado si | Deshabilitado | En curso | Éxito | Error |
|---|---|---|---|---|---|
| Nuevo pedido | Turno abierto (Caja) o sesión válida (Mesero) | Sin sesión | spinner | Abre carrito con folio provisional | Toast con motivo |
| Enviar a preparación | Hay líneas nuevas | Sin cambios | "Enviando…" | Muestra folio/estación | Reintenta con misma clave |
| Guardar pedido | Cambios pendientes | Sin cambios | "Guardando…" | Confirma guardado | Retiene cambios en pantalla |
| Solicitar cuenta | Pedido en Abierto o Entregado | Pagado/Cerrado | spinner | Marca indicador | Toast |
| Cobrar | Rol Caja/Admin + turno + saldo>0 | Rol Mesero | spinner | Muestra cambio y recibo | Toast; la clave idempotente **nunca** se libera: un reintento posterior reconoce y devuelve el pago previamente aplicado |
| Marcar entregado | Pedido Listo | Fuera de estado | — | Avanza estado | Toast |
| Cancelar | Autorización Admin | Pedido pagado sin devolución | Dialog motivo | Registra motivo y folio | Toast |
| Reimprimir | Pedido existe | — | spinner | Imprime | Toast |
| Cerrar turno | Sin pedidos abiertos de ese turno | Pedidos vivos | spinner | Imprime corte | Dialog bloqueante |

Convenciones comunes: hit target ≥ 44 px, ícono + texto, foco visible, contraste AA, confirmación dura para operaciones destructivas, mensajes en español, moneda MXN.

---

## 8. Componentes UI reutilizables

`AppShell`, `RoleNav`, `ProductGrid`, `CategoryTabs`, `OrderCart`, `ModifierDialog`, `TableGrid`, `OrderStatusBadge`, `PaymentPanel`, `ReceiptPreview`, `ShiftPanel`, `OperationalEmptyState`, `ConnectionStatus`. Se reutiliza paleta Latte y animaciones V12 ya en `globals.css`.

---

## 9. Dispositivos y accesibilidad

- Teléfono ≥ 360 px: carrito plegado, CTA persistente.
- Tableta: catálogo + carrito lateral.
- Computadora: columnas pedidos + cobro.
- Táctil 44 × 44 px mínimo, foco teclado, contraste AA, no depender solo de color.
- Indicador de conexión siempre visible; estados offline explícitos (nunca "guardado" sin ack).

### 9.1 Política offline mínima (A.1 — decisión confirmada)

- **Permitido sin red:** redactar borradores de pedido, editar líneas no enviadas y conservarlos localmente.
- **Bloqueado sin red:** enviar comanda confirmada al servidor, cobrar, aplicar devoluciones, cerrar turno.
- Al reconectarse, la aplicación recupera órdenes locales y propone reconciliarlas (enviar, descartar o fusionar). No se declara ninguna venta como guardada hasta recibir ack del servidor con `operation_key`.
- Offline completo (caja operando sin red con cobros) queda explícitamente **fuera de Fase 1**.

---

## 10. Pruebas de aceptación de la fase de diseño

Las pruebas detalladas y su mapeo requisito→pantalla→caso viven en [`CODIA_POS_FASE1_BACKLOG.md`](./CODIA_POS_FASE1_BACKLOG.md). Esta especificación queda abierta a revisión y validación conjunta con Víctor y Kevin.

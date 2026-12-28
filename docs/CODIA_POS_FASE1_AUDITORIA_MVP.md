# CODIA POS · Fase 1 — Auditoría del MVP

**Rama:** `proyecto`  · **Commit base:** `66c37aa` · **Fecha:** 2026-12-28
**Alcance:** lectura y clasificación. No se modificó código fuente.

## 1. Stack y hechos verificados

| Hecho | Evidencia | Observación |
|---|---|---|
| Next.js 16.3.8 + React 19.2.8 + TS + Tailwind 4 | `package.json`, `AGENTS.md` | Confirmado |
| Estado 100 % en cliente, sin backend | `src/context/CodiaContext.tsx:1-1373` | Persistencia parcial en `localStorage` vía `src/lib/moduleState.ts`; **no hay autenticación real** |
| El cambio de módulo vive en `activeTab` | `src/app/page.tsx:47-71` | No hay rutas por módulo; SPA con un switch |
| Permisos declarados pero sólo gating de UI | `src/types/index.ts:20-48`, `useCodia().hasPermission` en `page.tsx` | No hay enforcement servidor; oculta botones |
| Esquema Supabase propuesto, **no migrado** | `docs/supabase-schema-design.sql` | Documento de diseño, sin aplicación |
| `implementation-status.json` reporta avances históricos | `docs/implementation-status.json` | Estado histórico, no refleja Fase 1 |

## 2. Roles actuales vs. objetivo

El MVP mezcla dos taxonomías de rol que **contradicen** la decisión de Fase 1:

```ts
// src/types/index.ts:1-6
export type Role        = 'administrador' | 'barista' | 'cajero' | 'cocina' | 'encargado';
export type UserRole    = 'superadmin' | 'administrador' | 'encargado' | 'empleado' | 'cliente';
```

Fase 1 exige exactamente 3 perfiles: **Administrador, Caja, Mesero**. Decisión propuesta:

- Retirar de la navegación `superadmin`, `encargado`, `empleado`, `cliente`, `barista`, `cocina`.
- Introducir `UserRole = 'administrador' | 'caja' | 'mesero'` en una nueva unión, dejando el tipo heredado marcado `@deprecated` durante la migración de datos semilla.
- La vista "Cliente Consentido" / Wallet / Checador queda fuera del flujo operativo (ver §4).

## 3. Inventario de componentes y veredicto

Veredicto: **R** = reutilizable casi tal cual · **A** = reutilizable con ajustes · **D** = retirar de navegación operativa (preservar código tras feature flag) · **N** = construir nuevo.

| Ruta / archivo | Propósito actual | Veredicto Fase 1 | Notas |
|---|---|---|---|
| `src/app/page.tsx` | Switch de módulos por `activeTab` | **A** | Reducir a: Inicio, Nuevo pedido, Mesas, Pedidos, Caja, Historial, Configuración (Admin) |
| `src/app/layout.tsx` | Fuentes, metadata, Provider | **R** | — |
| `src/app/globals.css` | Tokens, animaciones V12 | **R** | Mantener |
| `src/app/checador/*` | Checador Hikvision (simulado) | **D** | Fuera de Fase 1 |
| `src/app/cliente/*` | Vista pública cliente | **D** | Fuera de Fase 1 |
| `src/app/codia-admin/*` | Panel técnico | **D** | Dejar como herramienta interna |
| `src/components/layout/AdminLayout.tsx` | Shell | **A** | Renombrar a `AppShell`; variantes por rol |
| `src/components/layout/Sidebar.tsx` (361 L) | Nav con colapsar | **A** | Reducir ítems a los 3 perfiles |
| `src/components/layout/Header.tsx` | Topbar | **A** | Quitar selector demo en producción |
| `src/components/login/LoginView.tsx` | Login demo | **A** | Base para autenticación real |
| `src/components/dashboard/DashboardView.tsx` | KPIs dueño | **D** | Fuera de Fase 1; conservar como módulo Admin fase posterior |
| `src/components/pos/PosView.tsx` (478 L) | Carrito monolítico | **A** | Partir en `ProductGrid`, `OrderCart`, `ModifierDialog`, `PaymentPanel` |
| `src/components/inventory/*` | Inventario avanzado | **D** | Sólo exponer para Admin fase posterior |
| `src/components/employees/*` | Nómina/asistencia | **D** | Fuera de Fase 1 |
| `src/components/finances/*` | OCR, CFDI | **D** | Fuera de Fase 1 |
| `src/components/loyalty/*` | Cliente Consentido | **D** | Fuera de Fase 1 |
| `src/components/customer/*` | Vista cliente | **D** | Fuera de Fase 1 |
| `src/components/bot/*` | Asistente | **D** | Fuera de Fase 1 |
| `src/components/reports/*` | Reportes demo | **D** | Fuera de Fase 1 |
| `src/components/settings/*` | Configuración | **A** | Base para Administrador mínimo (áreas, mesas, categorías, usuarios) |
| `src/context/CodiaContext.tsx` (1373 L) | Megatienda de estado | **A** | Partir por dominio: `AuthContext`, `CatalogContext`, `OrderContext`, `CashShiftContext` |
| `src/lib/promotions.ts` (`quoteSale`) | Motor de precios | **R** | Mantener; debe ejecutarse en servidor cuando exista |
| `src/lib/inventory.ts` | Descuento de insumos | **A** | Decidir reservar vs. consumir (§ riesgos) |
| `src/lib/moduleState.ts` | Persistencia local | **D** | Reemplazar por API/Supabase en Gate B |
| `src/lib/theme.ts` | Paleta Latte | **R** | Mantener |
| `src/lib/attendance.ts` | Checador | **D** | Fuera de Fase 1 |
| `src/config/codia-beta.json` | Permisos y roles demo | **A** | Rehacer para 3 roles |
| `src/data/seedData.*` | Semillas | **A** | Reemitir para 3 roles; mantener ficticio |
| `src/types/index.ts` (351 L) | Tipos globales | **A** | Ver §2 |

## 4. Módulos y rutas a **retirar de la navegación operativa** en Fase 1

No se elimina código; se desactiva su entrada desde el shell del empleado **y además se blinda su acceso directo por URL** con un gate server-side (middleware o guard en RPC) que rechaza al usuario autenticado si su rol ≠ Administrador o la función no está habilitada para su empresa/sucursal. Ocultar del menú no es seguridad. La ruta `/codia-admin` seguirá disponible como diagnóstico interno, también gateada. Los módulos conservan su estado `simulado` o `planeado` en `moduleState` y pueden regresar en fases posteriores.

- Cliente Consentido / Wallet / `loyalty`
- Checador y Pre-nómina / `employees`, `/checador`
- Finanzas, OCR, CFDI / `finances`
- Vista Cliente pública / `/cliente`
- Asistente IA / `bot`
- Reportes agregados / `reports`
- Inventario avanzado — se preservará **solo** lectura de existencias para control de ventas (ver §5).

## 5. Dependencias críticas que **sí** se conservan

1. `quoteSale(order, promotions)` como única fuente de verdad del precio (ver AGENTS.md).
2. Validación de stock al enviar comanda (`src/lib/inventory.ts`).
3. Tokens visuales V12 (`globals.css`) y componentes `ui/` (`CountUp`, badges, botones).
4. Zonas horarias México — `America/Mexico_City` (AGENTS.md).

## 6. Archivos sin uso detectados

Pendiente verificar con `ts-prune` / `knip` (**no se ejecutó** para no alterar lockfile). Candidatos prima facie:

- `*.backup.ts` en `src/data/`.
- Vistas listadas en §3 como **D** (sólo se retiran del menú operativo, no se borra código).

> **Erratum A.1 (2026-12-28):** `src/context/ModuleStateContext.tsx` **sí se utiliza** — está envolviendo la app desde `src/app/layout.tsx:4,32-34`. No está sin uso. Se queda como está hasta que exista la división por dominio del Sprint 1. Ningún componente se elimina en Gate A ni en Gate A.1.

## 7. Riesgos técnicos antes del Gate B

| Riesgo | Impacto | Mitigación propuesta |
|---|---|---|
| Permisos sólo en UI | Caja/Mesero pueden saltar gating por URL | RLS Supabase + verificación en API |
| Estado global monolítico | Imposible testear por dominio | Partir contextos (§3) |
| Promociones en navegador | Precio manipulable | Recalcular `quoteSale` en servidor atómicamente |
| Sin control de concurrencia | Dos cajas pueden cobrar el mismo pedido | Clave idempotente + versión de pedido |
| `localStorage` como persistencia | Pérdida de ventas al recargar | Migrar a Supabase; nunca declarar venta guardada sin ack |
| Impresión fallida reintenta venta | Doble cobro | Encolar impresión asociada a folio existente |

## 8. Hallazgos no verificables por Claude

- Si Supabase está provisionado en la cuenta de Víctor (no hay credenciales en repo, correcto).
- Política fiscal real (CFDI queda fuera de Fase 1 por decisión de alcance).
- Hardware real de impresora/terminal.
- Tiempos y SLA offline esperados.

Estos puntos pasan al listado de preguntas bloqueantes del resumen ejecutivo.

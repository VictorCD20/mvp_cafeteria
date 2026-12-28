# Sprint 1 — Contratos y ownership por subagente

**Rama:** `proyecto` · **Commit base:** `a91ff66` · **Fecha:** 2026-12-28
**Propósito:** fijar el mapa de archivos por subagente para evitar conflictos de edición durante Sprint 1. Esta tabla es el contrato de propiedad: ningún subagente edita archivos fuera de su columna sin coordinación explícita.

## Árbol objetivo de Sprint 1

```
src/
  fase1/
    types.ts                     # dominio FaseUno (3 roles, estados, permisos)
    permissions.ts               # matriz rol × acción + checker puro
    ids.ts                       # UUID v7 estable
    money.ts                     # utilidades centavos
    repos/
      contracts.ts               # interfaces de todos los repos
      index.ts                   # fábrica (JSON | Supabase)
      json/
        wal.ts                   # write-ahead log + locks + recovery
        store.ts                 # lectura/escritura atómica por path
        lockfile.ts              # locks compartidos/exclusivos
        paths.ts                 # resolución segura dentro de CODIA_DATA_DIR
        empresaRepo.ts
        userRepo.ts
        catalogRepo.ts
        orderRepo.ts
        paymentRepo.ts
        receiptRepo.ts
        cashShiftRepo.ts
        inventoryRepo.ts
        auditRepo.ts
        operationKeysRepo.ts
    app/
      quoteSale.ts               # motor con snapshots históricos
      enviarComanda.ts
      aplicarPago.ts
      marcarEntregado.ts
      cerrarPedido.ts
      cerrarTurno.ts
      aplicarDevolucion.ts
      auth.ts                    # login, sesión, hash PIN
      tenancy.ts                 # resolver empresa_id, sucursal_id
    http/
      middleware.ts              # cookie + rol + tenancy guard
      errors.ts
src/app/api/
  auth/login/route.ts
  auth/logout/route.ts
  admin/areas/route.ts
  admin/mesas/route.ts
  admin/productos/route.ts
  admin/cajas/route.ts
  admin/usuarios/route.ts
  pedidos/route.ts
  pedidos/[id]/route.ts
  cobros/route.ts
  turnos/route.ts
scripts/
  seed.ts
  backup.ts
  restore.ts
tests/
  fase1/
    wal.test.ts
    wal-crash.test.ts
    repos.contract.test.ts
    permissions.test.ts
    orderFlow.test.ts
    paymentIdempotency.test.ts
    tenancyIsolation.test.ts
    persistenceRestart.test.ts
data/                            # (gitignored) generado en runtime
```

## Mapa de propiedad

| Subagente | Edita | No edita |
|---|---|---|
| **Arquitectura/backend** | `src/fase1/types.ts`, `src/fase1/ids.ts`, `src/fase1/money.ts`, `src/fase1/repos/**`, `scripts/backup.ts`, `scripts/restore.ts`, `scripts/seed.ts` | `src/fase1/app/**`, `src/fase1/http/**`, `src/app/api/**`, componentes UI |
| **Seguridad** | `src/fase1/app/auth.ts`, `src/fase1/app/tenancy.ts`, `src/fase1/http/**`, `src/app/api/auth/**` | WAL, repos, UI |
| **Lógica de negocio** | `src/fase1/app/quoteSale.ts`, `src/fase1/app/enviarComanda.ts`, `src/fase1/app/aplicarPago.ts`, `src/fase1/app/marcarEntregado.ts`, `src/fase1/app/cerrarPedido.ts`, `src/fase1/app/cerrarTurno.ts`, `src/fase1/app/aplicarDevolucion.ts`, `src/app/api/pedidos/**`, `src/app/api/cobros/**`, `src/app/api/turnos/**` | WAL interno, UI, auth |
| **Frontend/UX** | `src/app/admin/**`, `src/components/admin/**` (nuevo), uso de contextos, nada en `src/fase1/` excepto consumir `types.ts` | `src/fase1/repos/**`, `src/fase1/app/**` |
| **QA independiente** | `tests/fase1/**` | Todo el src/ de producción |

## Contrato de datos mínimos (SB1-02)

- `FaseUnoRole = 'administrador' | 'caja' | 'mesero'`.
- Tipos heredados en `src/types/index.ts` quedan marcados `@deprecated` sin borrarse. Mapeo 1:1 en semillas.

## Reglas comunes

1. Toda escritura pasa por el WAL (`src/fase1/repos/json/wal.ts`). Nadie toca `fs.writeFile` directo sobre `data/`.
2. Toda lectura pasa por un `Repo.*`. Nadie lee `data/` directo.
3. `operation_key`, `audit` y `operation_keys` se escriben en la misma transacción que la acción (invariante Gate A.1).
4. Tests de interrupción (`wal-crash.test.ts`) deben pasar antes de habilitar cobros.
5. `data/` va en `.gitignore`. Secrets nunca en código.
6. `main` intacto. Commits solo en `proyecto`. Push sujeto a autorización.

## Protocolo de integración entre subagentes

- Cada subagente comienza por sus **interfaces** (tipos/contratos). Las publica, luego implementa.
- Si una interfaz cambia, se propone un diff mínimo en PR interno al resto antes de aplicar.
- QA ejecuta la suite completa después de cada merge por subagente.

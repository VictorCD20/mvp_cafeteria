# CODIA POS · Fase 1 — Persistencia local JSON (server-side)

**Versión:** 1.0 · **Rama:** `proyecto` · **Fecha:** 2026-12-28
**Decisión:** A.2. Fase 1 opera **sin Supabase**. Toda la persistencia vive en archivos JSON manejados por el servidor Next.js. Supabase/Postgres se construye por ingeniería inversa en el Sprint 6.

## 1. Objetivos

1. Entregar un POS funcional, auditable y con reinicios seguros usando solo archivos locales.
2. Mantener intactas las reglas del Gate A.1: 3 roles, estados, idempotencia perpetua, invariantes del modelo, aislamiento por empresa/sucursal.
3. Dejar un contrato de repositorios que permita cambiar JSON por Postgres/Supabase sin tocar la capa de aplicación.
4. Verificar que todos los datos sobreviven a `kill` + arranque.

## 2. Arquitectura por capas

```
┌─────────────────────────────────────────────┐
│ UI (Next.js App Router, componentes POS)    │
├─────────────────────────────────────────────┤
│ Route Handlers /api/*  (contrato HTTP/RPC)  │
├─────────────────────────────────────────────┤
│ Capa de aplicación                          │
│  - quote_sale, enviar_comanda, aplicar_pago │
│  - marcar_entregado, cerrar_pedido          │
│  - aplicar_devolucion, cerrar_turno         │
│  - verificación de rol, auditoría           │
├─────────────────────────────────────────────┤
│ Capa de repositorios (interfaces)           │
│  - EmpresaRepo, UserRepo, CatalogRepo       │
│  - OrderRepo, PaymentRepo, CashShiftRepo    │
│  - InventoryRepo, AuditRepo, ReceiptRepo    │
├─────────────────────────────────────────────┤
│ Implementación JSON (Fase 1)                │
│  - Store: lectura/escritura atómica         │
│  - Locks, versión, migraciones              │
└─────────────────────────────────────────────┘
          ↑ en Sprint 6 se reemplaza por
          │
┌─────────────────────────────────────────────┐
│ Implementación Supabase (PostgreSQL)        │
└─────────────────────────────────────────────┘
```

La capa de aplicación **no conoce** el almacenamiento. Las pruebas cubren los repositorios con doble implementación (JSON y, más adelante, Postgres).

## 3. Estructura en disco

Directorio base configurable por variable de entorno (`CODIA_DATA_DIR`, por defecto `./data`). Fuera del bundle de Next.js y del `.git`.

```
data/
  _meta/
    schema.json              # { "version": N, "migrated_at": "..." }
    locks/                   # locks por archivo
  empresas/
    <empresa_id>/
      empresa.json
      sucursales/
        <sucursal_id>/
          sucursal.json
          areas.json
          mesas.json
          categorias.json
          productos.json
          productos_precios.json
          variantes.json
          variantes_precios.json
          extras.json
          extras_precios.json
          promociones.json
          impuestos.json
          cajas_fisicas.json
          impresoras.json
          empleados.json
          users.json          # auth_user_id, PIN hash, rol
          turnos/<turno_id>.json
          pedidos/<pedido_id>.json
          comandas/<comanda_id>.json
          pagos/<pago_id>.json
          recibos/<recibo_id>.json
          devoluciones/<devolucion_id>.json
          movimientos_caja/<id>.json
          movimientos_inventario/<id>.json
          audit/<yyyy-mm>.jsonl
          operation_keys.json  # índice de idempotencia
```

Un archivo por entidad para registros transaccionales (pedidos, pagos, recibos, devoluciones, turnos) y archivos agregados para catálogo relativamente pequeño (productos, variantes). `audit/` usa `jsonl` por mes para apéndice rápido.

## 4. Formato de archivo

```jsonc
{
  "schema_version": 3,
  "id": "018f5f1a-...",
  "empresa_id": "018f...",
  "sucursal_id": "018f...",
  "version": 7,             // optimistic locking
  "created_at": "2026-12-28T11:23:05.482-06:00",
  "updated_at": "2026-12-28T11:24:11.903-06:00",
  "created_by": "user:...",
  "data": { /* payload tipado */ }
}
```

- `schema_version` acompaña **cada** archivo para permitir migraciones diferenciales.
- `version` bump obligatorio en cada escritura; conflictos se detectan comparando antes de guardar.
- IDs estables: UUID v7 (ordenado por tiempo) generados en servidor; nunca re-emitir.

## 5. Escritura atómica

Algoritmo (`writeAtomic(path, content)`):
1. Resolver `path` dentro de `CODIA_DATA_DIR` (rechaza traversal).
2. Tomar lock cooperativo `data/_meta/locks/<hash(path)>.lock` por tiempo acotado.
3. Leer archivo, validar `version` esperada; si no coincide → `ConflictError`.
4. Escribir en `path.tmp` el contenido completo (nunca parcial).
5. `fsync(path.tmp)`.
6. `rename(path.tmp, path)` (atómico en el mismo FS).
7. `fsync(directorio)`.
8. Liberar lock.

Para operaciones que tocan varios archivos (ej. `aplicar_pago` escribe `pago`, `pago_parte[]`, `recibo`, `movimiento_caja` y actualiza `pedido`):
- Se usa un **journal**: `data/_meta/journal/<op_id>.jsonl` describe cambios → se aplican en orden → journal se marca `commit` → al final se eliminan temporales.
- Si el proceso cae a mitad, al iniciar se replican los journal `commit` y se descartan los que no llegaron a `commit`.

## 6. Idempotencia perpetua

- `operation_keys.json` por sucursal mapea `operation_key → { entidad, id, ts }`.
- Cualquier RPC que acepte `operation_key` consulta primero el índice. Si existe, retorna el resultado previo sin cambios.
- No se expira, no se reusa, no se borra.

## 7. Concurrencia

- Lock por archivo + lock a nivel operación (ej. `cobrar:pedido:<id>`) impide doble cobro simultáneo.
- Dos cajas intentando cobrar el mismo pedido: solo una obtiene el lock; la otra recibe conflicto con el estado actual.
- La capa HTTP serializa por `pedido_id` cuando hace falta.

## 8. Esquema versionado y migraciones

- `data/_meta/schema.json` guarda la versión global.
- `migrations/<n>_<slug>.ts` ejecuta transformaciones por archivo, idempotentes, con dry-run y rollback copia-sombra.
- Migraciones corren al arrancar; si falla, el servidor no sirve escrituras hasta resolver.

## 9. Backups y restauración

- `scripts/backup.ts`: snapshot tar.gz de `data/` con timestamp.
- `scripts/restore.ts`: valida `schema_version` y restaura.
- Semilla ficticia vive en `data/seed/` y puede reinstalarse con `scripts/seed.ts` (solo entorno dev/test).

## 10. Seguridad de archivos y del servidor

- `CODIA_DATA_DIR` debe estar fuera del `public/` y del bundle.
- El servidor aplica el mismo RLS lógico que tendría Postgres: cada repositorio filtra por `empresa_id`/`sucursal_id` tomados del JWT/cookie, no del request.
- PIN se guarda con `argon2id`; las sesiones son cookies firmadas (`httpOnly`, `secure`, `sameSite=lax`).
- Ningún PAN/CVV se escribe en JSON; únicamente últimos 4 y referencia.
- Los JSON **no** se versionan en Git. Se añade `data/` a `.gitignore`.

## 11. Pruebas de persistencia

- **Unitarias:** repositorios JSON cubren CRUD, idempotencia, conflicto de versión.
- **Integración:** flujo pedido → comanda → pago → entrega → cierre; verifica archivos resultantes.
- **Resiliencia:** script que mata el proceso en medio de una transacción multi-archivo y confirma que, tras rearrancar, o se aplicó completo o no se aplicó nada.
- **Reinicio limpio:** suite que detiene el servidor, levanta otro proceso y lee el estado completo.
- **Carga mínima:** 50 pedidos concurrentes contra el mismo directorio para asegurar que los locks no se degradan.

## 12. Camino a Supabase (Sprint 6)

1. Exportar los JSON vivientes a un diccionario de datos y volúmenes reales observados.
2. Refinar el DDL propuesto en `CODIA_POS_FASE1_MODELO_DATOS.md` con lo aprendido (índices, enums, validaciones).
3. Script importador `json → postgres` idempotente, verificable con checksums por tabla.
4. Reemplazar la implementación JSON de cada repositorio por la Supabase; **la capa de aplicación no cambia**.
5. Ejecutar corridas paralelas en staging antes de corte definitivo.

## 13. Qué sigue intacto del Gate A.1

- 3 roles exactos, enforcement server-side.
- Estados operativos y financieros con transiciones blindadas.
- `operation_key` perpetua.
- Precios y promociones historizados; snapshots por línea; sin recálculo retroactivo.
- Pago desglosado en `pago_parte`; devoluciones ligadas al pago original.
- Cierre de turno sobre caja física, con bloqueo si hay pedidos vivos.
- Aislamiento por empresa/sucursal verificado por pruebas.
- Auditoría de acciones sensibles.

## 14. Fuera de alcance de este documento

- Conexión a servicios externos (impresoras físicas específicas, pasarelas de pago).
- Despliegue productivo. El piloto corre en entorno de prueba separado con datos ficticios.
- Multi-nodo / clustering. Fase 1 asume un único servidor Node por local.

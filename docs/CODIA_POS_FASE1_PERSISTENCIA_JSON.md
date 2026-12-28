# CODIA POS · Fase 1 — Persistencia local JSON (server-side)

**Versión:** 1.1 (A.2.1) · **Rama:** `proyecto` · **Fecha:** 2026-12-28
**Decisión:** A.2. Fase 1 opera **sin Supabase**. Toda la persistencia vive en archivos JSON manejados por el servidor Next.js. Supabase/Postgres se construye por ingeniería inversa en el Sprint 6.

**A.2.1 (hallazgo de Víctor):** el algoritmo de journal anterior podía dejar archivos a medio aplicar si el proceso caía entre escrituras y antes del `commit`. §5 reescribe el protocolo como write-ahead log con staging separado del árbol vivo; §9 ajusta los backups para que capturen vistas consistentes; §5.5 integra la idempotencia y §5.6 la auditoría dentro de la misma transacción.

**A.2.2 (lineamientos de Sprint 1 confirmados por Víctor):**
- **Bloqueos efectivos durante toda la lectura/transacción:** el lock de cada path se adquiere al iniciar la lectura (no solo al escribir) y se libera hasta `APPLIED` o hasta liberar por recuperación; cualquier request que toque esos paths espera.
- **Recuperación ante caídas verificable:** la suite de §5.7 es obligatoria antes de habilitar cobros y se ejecuta en CI del Sprint 1.
- **Solo backup con escrituras detenidas** (cold backup, §9). El modo caliente queda **fuera** de Fase 1 y se evaluará en una fase posterior.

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

## 5. Escritura atómica (write-ahead log, corregido A.2.1)

### 5.1 Escritura atómica de un solo archivo

Algoritmo (`writeAtomic(path, content)`):
1. Resolver `path` dentro de `CODIA_DATA_DIR` (rechaza traversal).
2. Tomar lock cooperativo `data/_meta/locks/<hash(path)>.lock` por tiempo acotado.
3. Leer archivo, validar `version` esperada; si no coincide → `ConflictError`.
4. Escribir en `path.tmp` el contenido completo (nunca parcial).
5. `fsync(path.tmp)`.
6. `rename(path.tmp, path)` (atómico en el mismo FS).
7. `fsync(directorio)`.
8. Liberar lock.

### 5.2 Transacciones multi-archivo — write-ahead log con recuperación real

Observación de Víctor (correcta): escribir varios archivos **antes** de marcar `commit` deja mitades en disco si el proceso cae; descartar el journal en el arranque no deshace lo ya escrito. Corrección:

**Principio:** nunca se toca un archivo de destino hasta que el log de intención esté íntegro y marcado `commit`. Durante la operación los lectores no ven cambios parciales porque todas las escrituras van primero a un área de staging separada del árbol vivo.

Estructura:

```
data/_meta/
  wal/
    <op_id>/
      intent.json         # plan completo: archivos, versiones origen, checksum destino
      stage/<path-hash>   # contenido final por archivo destino (uno por path)
      COMMIT              # marcador de corte (archivo vacío, fsync)
      APPLIED             # marcador de aplicación completa
```

Fases:

1. **PREPARE.**
   1. Generar `op_id` UUID v7.
   2. Tomar locks en **todos** los paths objetivo + `operation_keys.json` + `audit/<yyyy-mm>.jsonl` en orden canónico (previene deadlocks).
   3. Leer versión actual de cada archivo; abortar si cualquier `expected_version` no coincide (`ConflictError`).
   4. Calcular contenido final de cada archivo (incluida la entrada en `operation_keys` y la línea de auditoría) y escribirlos en `wal/<op_id>/stage/<path-hash>` con `fsync`.
   5. Escribir `wal/<op_id>/intent.json` con la lista exacta de `{ path, path-hash, from_version, to_version, sha256_destino }` y `fsync`.
   6. `fsync` del directorio `wal/<op_id>/`.
2. **COMMIT.**
   1. Crear `wal/<op_id>/COMMIT` (archivo vacío), `fsync`, `fsync` del directorio. Este rename-del-marcador es el punto único de corte.
3. **APPLY.**
   1. Para cada archivo del `intent.json`, en orden: `rename(stage/<hash>, destino)` seguido de `fsync(directorio del destino)`. Los renames son idempotentes porque el contenido origen está firmado por `sha256`.
   2. Al terminar todos, crear `wal/<op_id>/APPLIED` (`fsync`) y liberar locks.
4. **CLEANUP.** Borrar `wal/<op_id>/` (asincrónico, no crítico).

### 5.3 Recuperación al arrancar (determinista)

Antes de aceptar cualquier request:

1. Enumerar `data/_meta/wal/*/`.
2. Para cada `op_id`:
   - Si **no existe** `COMMIT` → eliminar `wal/<op_id>/` por completo (incluye `stage/`). Nada del árbol vivo fue tocado todavía por el contrato de la fase 5.2, así que no hay nada que deshacer. Garantía: durante PREPARE solo se escribe dentro de `wal/<op_id>/`.
   - Si existe `COMMIT` pero falta `APPLIED` → **reaplicar APPLY**. Para cada entrada del `intent.json`:
     - Comparar `sha256` del archivo destino actual. Si coincide con `sha256_destino`, ese archivo ya fue aplicado; saltar.
     - En caso contrario, releer `stage/<hash>`, verificar su `sha256`, y hacer `rename(stage/<hash>, destino)` + `fsync`.
   - Al terminar, crear `APPLIED` y borrar `wal/<op_id>/`.
3. Si existe `APPLIED` → `wal/<op_id>/` puede borrarse sin más.

Invariante: el árbol vivo solo cambia después de que `COMMIT` está en disco. Por tanto, una caída antes de `COMMIT` no deja escrituras parciales y una caída después deja la operación recuperable hasta completarla.

### 5.4 Bloqueo coherente de lecturas y escrituras (A.2.2)

- Toda lectura pasa por el repositorio, no por `fs.readFile` directo.
- El repositorio toma el lock del path **al comenzar la lectura** (modo compartido) y lo mantiene hasta que la operación que la motive termine. No existen lecturas "al vuelo" sin lock.
- Durante una operación que vaya a escribir, el lock se escala a exclusivo al iniciar PREPARE y se conserva hasta `APPLIED`.
- El repositorio consulta además `data/_meta/wal_index.json` (mapa `path → op_id en curso`) actualizado dentro del lock de PREPARE.
- Si un `path` está en una operación **sin `APPLIED`**, el lector espera hasta que la recuperación o la fase APPLY lo liberen. Timeout acotado con error claro.
- Los readers nunca ven `stage/*`; solo el árbol vivo.
- Los locks de PREPARE se mantienen hasta `APPLIED` o liberación tras recuperación.

### 5.5 Idempotencia dentro de la misma transacción

- `operation_keys.json` es un archivo destino más dentro del `intent.json`.
- La inserción `operation_key → { entidad, id, ts, sha256_resultado }` se escribe en el mismo `stage` y se aplica junto con el resto, en la misma COMMIT.
- Por tanto, un cobro aplicado implica **siempre** que la clave idempotente quedó registrada: un reintento después de una caída recibirá el mismo resultado sin reejecutar lógica.
- Si la fase PREPARE detecta que `operation_key` ya existe, aborta y devuelve el resultado previo sin tocar nada.

### 5.6 Auditoría dentro de la misma transacción

- Las líneas de `audit/<yyyy-mm>.jsonl` también son contenido de `stage` del `op_id` correspondiente (append representado como "nueva versión del archivo con una línea más" + checksum).
- Nunca existe un cambio de estado aplicado sin su registro de auditoría ni viceversa.
- Para ficheros `.jsonl` muy grandes se usa una variante que aprovecha `O_APPEND` solo **tras** `COMMIT`; el `intent.json` incluye el offset esperado y el `sha256` del bloque añadido, verificable en recuperación.

### 5.7 Pruebas obligatorias de interrupción

Las siguientes pruebas deben pasar antes de habilitar cobros:

- **Crash en PREPARE antes de `intent.json` íntegro:** árbol vivo intacto, `wal/` barrido al arranque.
- **Crash tras `intent.json` pero antes de `COMMIT`:** árbol vivo intacto, `wal/` barrido al arranque.
- **Crash justo entre `COMMIT` y primer `rename`:** recuperación reaplica todo; resultado idéntico al escenario sin crash.
- **Crash a mitad de los `rename` del APPLY:** recuperación continúa desde donde quedó; `sha256` por archivo evita doble aplicación.
- **Crash entre `APPLIED` y `CLEANUP`:** sin efecto funcional; `wal/` se barre al arranque.
- **Lectura concurrente durante PREPARE/APPLY:** lectores esperan y luego ven el estado nuevo, nunca uno mixto.
- **Doble cobro:** dos requests con misma `operation_key` entregan el mismo resultado sin aplicar dos veces.
- **Pérdida del proceso matador:** se repite la prueba con `SIGKILL` en cada punto anterior.

Cada escenario se automatiza inyectando un hook de `crash-after=<paso>` en la implementación del WAL.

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

## 9. Backups y restauración (corregido A.2.1)

Los backups deben capturar una vista **consistente** del árbol vivo. No basta con `tar` sobre `data/` mientras el servidor opera.

Procedimiento:

1. `scripts/backup.ts` toma un lock global de escritura (`data/_meta/locks/_global_write.lock`) que la fase PREPARE respeta: no se admiten nuevas operaciones hasta liberar.
2. Espera a que no queden `wal/<op_id>/` sin `APPLIED` (ejecuta recuperación si hace falta).
3. Lee `data/_meta/schema.json` y registra la versión.
4. Empaqueta `data/` **excluyendo** `data/_meta/wal/` y `data/_meta/locks/`. Incluye `_meta/schema.json` y la lista de `sha256` por archivo.
5. Libera el lock global.

`scripts/restore.ts` valida `schema_version`, verifica `sha256` por archivo y restaura a un directorio vacío; se niega a restaurar sobre un `CODIA_DATA_DIR` con datos distintos. Al arrancar el servidor sobre la restauración, la recuperación del §5.3 debe quedar en vacío.

El modo "hot backup" (sin detener escrituras) queda **excluido de Fase 1** por decisión de Víctor (A.2.2). Fase 1 opera exclusivamente con el procedimiento de backup en frío descrito arriba.

Semilla ficticia vive en `data/seed/` y puede reinstalarse con `scripts/seed.ts` (solo entorno dev/test).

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

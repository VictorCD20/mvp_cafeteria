// TxnRunner JSON: colecta escrituras y las commitea de modo atómico por WAL.
// Garantiza que operation_keys, audit y los cambios de estado viven en la misma
// transacción (invariantes Gate A.1 §5.5 y §5.6).
import type { Id, AuditEntry } from '../../types.ts';
import { newId } from '../../ids.ts';
import type {
  TenancyScope, Txn, TxnRunner, TxnWork, Versioned, OperationResult,
} from '../contracts.ts';
import { commitAtomic, type StagedWrite } from './wal.ts';
import { encodeEnvelope, readVersioned, readAll as storeReadAll, opKeysPath, auditPath } from './store.ts';
import { getDataDir, safeJoin } from './paths.ts';
import { acquire } from './lockfile.ts';

interface StageEntry {
  repoKey: string;
  id: Id;
  from_version: number | null;
  to_version: number;
  content: string;
}

interface TxnState {
  stages: Map<string, StageEntry>;  // key: relPath absoluto lógico → una escritura
  opKey: string | null;
  opResult: OperationResult | null;
  audit: AuditEntry[];
}

function monthKey(iso: string): string {
  return iso.slice(0, 7);  // YYYY-MM
}

function makeTxn(scope: TenancyScope, actor: Id, state: TxnState, dataDir: string): Txn {
  function relPathFor(repoKey: string, id: Id): string {
    // Convención de ownership: cada repoKey maneja su propia raíz.
    // El repoKey incluye la carpeta destino relativa a la sucursal.
    return `empresas/${scope.empresa_id}/sucursales/${scope.sucursal_id}/${repoKey}/${id}.json`;
  }

  return {
    async read<T>(repoKey: string, id: Id): Promise<Versioned<T> | null> {
      // Si ya está staged, devolver el valor stageado.
      const key = relPathFor(repoKey, id);
      const staged = state.stages.get(key);
      if (staged) {
        const parsed = JSON.parse(staged.content) as { value: T; version: number };
        return { version: parsed.version, value: parsed.value };
      }
      return readVersioned<T>(key, dataDir);
    },
    async readAll<T>(repoKey: string): Promise<Array<Versioned<T>>> {
      const rel = `empresas/${scope.empresa_id}/sucursales/${scope.sucursal_id}/${repoKey}`;
      return storeReadAll<T>(rel, dataDir);
    },
    stage<T>(repoKey: string, id: Id, prev: Versioned<T> | null, next: T): void {
      const relPath = relPathFor(repoKey, id);
      const from_version = prev?.version ?? null;
      const to_version = (prev?.version ?? 0) + 1;
      state.stages.set(relPath, {
        repoKey, id, from_version, to_version,
        content: encodeEnvelope(next, to_version),
      });
    },
    recordOperation(key: string, result: OperationResult): void {
      if (state.opKey && state.opKey !== key) {
        throw new Error('TxnRunner: operation_key cambió dentro de la transacción');
      }
      state.opKey = key;
      state.opResult = result;
    },
    audit(entry: Omit<AuditEntry, 'id' | 'ts'>): void {
      state.audit.push({
        ...entry,
        id: newId(),
        ts: new Date().toISOString() as AuditEntry['ts'],
      });
    },
  };
}

interface OpKeyIndex { [key: string]: OperationResult }

function buildOpKeyWrite(
  scope: TenancyScope,
  dataDir: string,
  key: string,
  result: OperationResult,
): StagedWrite {
  const rel = opKeysPath(scope.empresa_id, scope.sucursal_id);
  const existing = readVersioned<OpKeyIndex>(rel, dataDir);
  const nextIndex: OpKeyIndex = { ...(existing?.value ?? {}), [key]: result };
  const to_version = (existing?.version ?? 0) + 1;
  return {
    relPath: rel,
    from_version: existing?.version ?? null,
    to_version,
    content: encodeEnvelope(nextIndex, to_version),
  };
}

function buildAuditWrite(
  empresa_id: Id,
  dataDir: string,
  entries: AuditEntry[],
): StagedWrite | null {
  if (entries.length === 0) return null;
  const month = monthKey(entries[0].ts as string);
  const rel = auditPath(empresa_id, month);
  const existing = readVersioned<{ entries: AuditEntry[] }>(rel, dataDir);
  const merged = [...(existing?.value?.entries ?? []), ...entries];
  const to_version = (existing?.version ?? 0) + 1;
  return {
    relPath: rel,
    from_version: existing?.version ?? null,
    to_version,
    content: encodeEnvelope({ entries: merged }, to_version),
  };
}

export function createJsonTxnRunner(opts: { dataDir?: string } = {}): TxnRunner {
  const dataDir = opts.dataDir ?? getDataDir();

  async function execute<R>(
    scope: TenancyScope,
    actor: Id,
    operation_key: string | null,
    work: TxnWork<R>,
  ): Promise<R> {
    // Idempotencia bajo lock: si operation_key viene, tomamos el lock exclusivo
    // del índice ANTES de leer. Dos solicitudes simultáneas con la misma clave
    // se serializan y la segunda ve el resultado de la primera.
    const txnId = newId();
    const opKeysAbs = safeJoin(dataDir, opKeysPath(scope.empresa_id, scope.sucursal_id));
    const opKeyLock = operation_key
      ? await acquire(dataDir, opKeysAbs, txnId, 'exclusive')
      : null;

    try {
      if (operation_key) {
        const idx = readVersioned<OpKeyIndex>(opKeysPath(scope.empresa_id, scope.sucursal_id), dataDir);
        const prior = idx?.value?.[operation_key];
        if (prior) {
          const rel = `empresas/${scope.empresa_id}/sucursales/${scope.sucursal_id}/${prior.entidad}/${prior.id}.json`;
          const envelope = readVersioned<unknown>(rel, dataDir);
          if (envelope) return envelope.value as R;
        }
      }

      return await runWork<R>(scope, actor, operation_key, work, txnId);
    } finally {
      opKeyLock?.release();
    }
  }

  async function runWork<R>(
    scope: TenancyScope,
    actor: Id,
    operation_key: string | null,
    work: TxnWork<R>,
    txnId: string,
  ): Promise<R> {
    const state: TxnState = { stages: new Map(), opKey: null, opResult: null, audit: [] };
    const txn = makeTxn(scope, actor, state, dataDir);
    const result = await work(txn);

    if (operation_key && !state.opKey) {
      throw new Error('TxnRunner: operation_key provisto pero work() no llamó recordOperation');
    }

    const writes: StagedWrite[] = [...state.stages.values()].map((s) => ({
      relPath: s.repoKey.startsWith('empresas/')
        ? s.repoKey
        : `empresas/${scope.empresa_id}/sucursales/${scope.sucursal_id}/${s.repoKey}/${s.id}.json`,
      from_version: s.from_version,
      to_version: s.to_version,
      content: s.content,
    }));

    // Reemplazamos relPath por la ruta ya computada en stage() — la calculamos en el Map key.
    writes.length = 0;
    for (const [relPath, s] of state.stages) {
      writes.push({
        relPath,
        from_version: s.from_version,
        to_version: s.to_version,
        content: s.content,
      });
    }

    // operation_keys y audit viven en la misma transacción.
    if (state.opKey && state.opResult) {
      writes.push(buildOpKeyWrite(scope, dataDir, state.opKey, state.opResult));
    }
    const auditWrite = buildAuditWrite(scope.empresa_id, dataDir, state.audit);
    if (auditWrite) writes.push(auditWrite);

    if (writes.length === 0) return result;

    // El op_id del WAL es el mismo txnId: así el lock exclusivo que ya
    // tenemos sobre operation_keys.json se considera reentrante y commitAtomic
    // no se queda esperándose a sí mismo.
    await commitAtomic(writes, { dataDir, op_id: txnId });
    return result;
  }

  return {
    run<R>(scope: TenancyScope, actor: Id, work: TxnWork<R>): Promise<R> {
      return execute<R>(scope, actor, null, work);
    },
    runIdempotent<R>(scope: TenancyScope, actor: Id, operation_key: string, work: TxnWork<R>): Promise<R> {
      return execute<R>(scope, actor, operation_key, work);
    },
  };
}

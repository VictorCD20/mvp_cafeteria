// Locks cooperativos por path. Reentrada por operación (op_id).
// Implementación en-proceso; suficiente para Fase 1 (un servidor Node por local).
import { hashPath } from './paths.ts';

type Mode = 'shared' | 'exclusive';

interface Waiter {
  op_id: string;
  mode: Mode;
  /** Awarded by drain; no-op si ya fue cancelado por timeout. */
  resolve: () => void;
  /** `true` una vez que el waiter se awarded o se canceló; evita doble entrega. */
  settled: boolean;
}

interface LockState {
  holders: Map<string, Mode>;      // op_id -> mode
  pending: Waiter[];
}

const locks = new Map<string, LockState>();

export interface LockHandle {
  readonly path: string;
  readonly mode: Mode;
  readonly op_id: string;
  release(): void;
  upgrade(): Promise<void>;
}

function keyOf(dataDir: string, path: string): string {
  return `${hashPath(dataDir)}:${hashPath(path)}`;
}

function canAcquire(state: LockState, op_id: string, mode: Mode): boolean {
  if (state.holders.size === 0) return true;
  if (state.holders.has(op_id)) {
    // reentrada: compatible si el nuevo modo es igual o menor
    const cur = state.holders.get(op_id)!;
    if (mode === 'shared' && cur === 'exclusive') return true;
    if (mode === 'shared' && cur === 'shared') return true;
    return mode === 'exclusive' && cur === 'exclusive';
  }
  // existen otros holders
  if (mode === 'exclusive') return false;
  for (const m of state.holders.values()) if (m === 'exclusive') return false;
  return true;
}

export async function acquire(
  dataDir: string,
  targetPath: string,
  op_id: string,
  mode: Mode,
  timeoutMs = 5_000,
): Promise<LockHandle> {
  const key = keyOf(dataDir, targetPath);
  const state: LockState = locks.get(key) ?? { holders: new Map<string, Mode>(), pending: [] as Waiter[] };
  locks.set(key, state);

  if (canAcquire(state, op_id, mode)) {
    // Si ya era shared y pedimos exclusive, upgrade directo (nadie más tiene).
    state.holders.set(op_id, mode);
    return handleOf(dataDir, targetPath, op_id, mode);
  }

  await new Promise<void>((resolveOuter, rejectOuter) => {
    const waiter: Waiter = {
      op_id,
      mode,
      settled: false,
      resolve: () => {
        if (waiter.settled) return;      // ya cancelado por timeout
        waiter.settled = true;
        clearTimeout(timer);
        state.holders.set(op_id, mode);
        resolveOuter();
      },
    };

    const timer = setTimeout(() => {
      if (waiter.settled) return;        // ya awarded por drain
      waiter.settled = true;
      const idx = state.pending.indexOf(waiter);
      if (idx >= 0) state.pending.splice(idx, 1);
      rejectOuter(new LockTimeoutError(targetPath, mode, timeoutMs));
    }, timeoutMs);

    state.pending.push(waiter);
  });

  return handleOf(dataDir, targetPath, op_id, mode);
}

function handleOf(dataDir: string, p: string, op_id: string, mode: Mode): LockHandle {
  const key = keyOf(dataDir, p);
  return {
    path: p,
    mode,
    op_id,
    release(): void {
      const state = locks.get(key);
      if (!state) return;
      state.holders.delete(op_id);
      drain(state);
      if (state.holders.size === 0 && state.pending.length === 0) locks.delete(key);
    },
    async upgrade(): Promise<void> {
      const state = locks.get(key);
      if (!state) throw new Error('lock perdido');
      if (state.holders.get(op_id) === 'exclusive') return;
      if (state.holders.size === 1 && state.holders.has(op_id)) {
        state.holders.set(op_id, 'exclusive');
        return;
      }
      // liberamos shared propio y re-encolamos exclusive
      state.holders.delete(op_id);
      drain(state);
      await acquire(dataDir, p, op_id, 'exclusive');
    },
  };
}

function drain(state: LockState): void {
  for (;;) {
    const next = state.pending[0];
    if (!next) return;
    if (next.settled) { state.pending.shift(); continue; }  // waiter cancelado por timeout; descartar
    if (!canAcquire(state, next.op_id, next.mode)) return;
    state.pending.shift();
    next.resolve();
  }
}

export class LockTimeoutError extends Error {
  readonly code = 'LOCK_TIMEOUT';
  readonly path: string;
  readonly mode: Mode;
  readonly timeoutMs: number;
  constructor(targetPath: string, mode: Mode, timeoutMs: number) {
    super(`Timeout ${timeoutMs}ms esperando lock ${mode} en ${targetPath}`);
    this.path = targetPath;
    this.mode = mode;
    this.timeoutMs = timeoutMs;
  }
}

/**
 * Adquiere varios locks en orden canónico (lex ascendente) para evitar deadlocks.
 * Libera todo si falla alguno.
 */
export async function acquireMany(
  dataDir: string,
  paths: string[],
  op_id: string,
  mode: Mode,
  timeoutMs = 5_000,
): Promise<LockHandle[]> {
  const sorted = [...new Set(paths)].sort();
  const handles: LockHandle[] = [];
  try {
    for (const p of sorted) {
      handles.push(await acquire(dataDir, p, op_id, mode, timeoutMs));
    }
    return handles;
  } catch (err) {
    for (const h of handles) h.release();
    throw err;
  }
}

/** Test only: estado actual (para aserciones). */
export function _debugState(): Map<string, { holders: Array<[string, Mode]>; pending: number }> {
  const out = new Map<string, { holders: Array<[string, Mode]>; pending: number }>();
  for (const [k, s] of locks) out.set(k, { holders: [...s.holders.entries()], pending: s.pending.length });
  return out;
}

/** Test only: resetea el estado global. Nunca llamar en runtime. */
export function _resetLocks(): void {
  locks.clear();
}

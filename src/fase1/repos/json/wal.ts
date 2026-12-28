// Write-Ahead Log con staging separado y recuperación determinista.
// Protocolo: PREPARE → COMMIT → APPLY → CLEANUP. Ver docs/CODIA_POS_FASE1_PERSISTENCIA_JSON.md §5.
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { safeJoin, hashPath, getDataDir } from './paths.ts';
import { acquireMany, type LockHandle } from './lockfile.ts';

/** Hooks de prueba: detienen la ejecución en el paso indicado con una excepción. */
export type CrashPoint =
  | 'after_intent_partial'
  | 'after_intent'
  | 'before_commit'
  | 'between_commit_and_first_rename'
  | 'between_renames'
  | 'before_applied'
  | 'after_applied';

export interface CrashHook {
  at(point: CrashPoint): void;
}

export const noopCrashHook: CrashHook = { at() {} };

let _defaultCrashHook: CrashHook = noopCrashHook;
/** Fija un crash hook por defecto para este proceso. Solo para pruebas. */
export function setDefaultCrashHook(hook: CrashHook): void {
  _defaultCrashHook = hook;
}

export interface StagedWrite {
  /** Path lógico dentro de dataDir (p. ej. "empresas/<id>/pedidos/<pid>.json"). */
  relPath: string;
  /** Versión esperada en disco; `null` si el archivo no existe aún. */
  from_version: number | null;
  /** Nueva versión a escribir. */
  to_version: number;
  /** Contenido final serializado (string). */
  content: string;
}

export interface Intent {
  op_id: string;
  created_at: string;
  dataDir: string;
  entries: Array<StagedWrite & { path_hash: string; sha256_destino: string }>;
}

export interface CommitResult {
  op_id: string;
  applied: number;
}

const WAL = '_meta/wal';

function sha256(s: string): string {
  return createHash('sha256').update(s).digest('hex');
}

function ensureDir(p: string): void {
  fs.mkdirSync(p, { recursive: true });
}

function fsyncFile(fd: number): void {
  try { fs.fsyncSync(fd); } catch { /* best effort */ }
}

function fsyncDir(dir: string): void {
  try {
    const fd = fs.openSync(dir, 'r');
    try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  } catch { /* algunos FS no permiten fsync de directorio; mejor esfuerzo */ }
}

function writeAtomicBytes(dest: string, content: string): void {
  ensureDir(path.dirname(dest));
  const tmp = dest + '.tmp.' + process.pid + '.' + Date.now();
  const fd = fs.openSync(tmp, 'w');
  try {
    fs.writeFileSync(fd, content);
    fsyncFile(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmp, dest);
  fsyncDir(path.dirname(dest));
}

function readFileOrNull(p: string): string | null {
  try { return fs.readFileSync(p, 'utf8'); } catch { return null; }
}

export interface WalOptions {
  dataDir?: string;
  crashHook?: CrashHook;
  /** Si el caller ya tiene un op_id (p. ej. TxnRunner con locks pre-adquiridos),
   *  lo reusamos aquí para que los locks sean reentrantes. */
  op_id?: string;
}

/**
 * Ejecuta una transacción atómica multi-archivo.
 * `writes` contiene los contenidos finales (ya construidos por la capa de aplicación).
 */
export async function commitAtomic(
  writes: StagedWrite[],
  opts: WalOptions = {},
): Promise<CommitResult> {
  const dataDir = opts.dataDir ?? getDataDir();
  const crash = opts.crashHook ?? _defaultCrashHook;
  if (writes.length === 0) throw new Error('commitAtomic sin writes');

  const op_id = opts.op_id ?? randomUUID();
  const walDir = safeJoin(dataDir, WAL, op_id);
  const stageDir = safeJoin(walDir, 'stage');

  // Locks en orden canónico (todos exclusivos).
  const absPaths = writes.map(w => safeJoin(dataDir, w.relPath));
  const handles: LockHandle[] = await acquireMany(dataDir, absPaths, op_id, 'exclusive');

  try {
    // 0. Validar versiones antes de staged content.
    for (const w of writes) {
      const abs = safeJoin(dataDir, w.relPath);
      const actual = readFileOrNull(abs);
      if (actual === null) {
        if (w.from_version !== null) {
          throw new ConflictError(w.relPath, w.from_version, null);
        }
      } else {
        const parsed = JSON.parse(actual) as { version: number };
        if (parsed.version !== w.from_version) {
          throw new ConflictError(w.relPath, w.from_version, parsed.version);
        }
      }
    }

    // 1. PREPARE: escribir stage/<hash> y luego intent.json.
    ensureDir(stageDir);
    const entries: Intent['entries'] = [];
    for (const w of writes) {
      const h = hashPath(w.relPath);
      const stagePath = safeJoin(stageDir, h);
      writeAtomicBytes(stagePath, w.content);
      entries.push({
        ...w,
        path_hash: h,
        sha256_destino: sha256(w.content),
      });
      crash.at('after_intent_partial');
    }
    const intent: Intent = {
      op_id,
      created_at: new Date().toISOString(),
      dataDir,
      entries,
    };
    writeAtomicBytes(safeJoin(walDir, 'intent.json'), JSON.stringify(intent));
    fsyncDir(walDir);
    crash.at('after_intent');

    // 2. COMMIT: marcador único.
    crash.at('before_commit');
    writeAtomicBytes(safeJoin(walDir, 'COMMIT'), '');
    fsyncDir(walDir);
    crash.at('between_commit_and_first_rename');

    // 3. APPLY: renombrar stage/<hash> → destino, idempotente por sha256.
    let applied = 0;
    for (const e of entries) {
      const dest = safeJoin(dataDir, e.relPath);
      const current = readFileOrNull(dest);
      if (current !== null && sha256(current) === e.sha256_destino) {
        applied++;
        crash.at('between_renames');
        continue;
      }
      ensureDir(path.dirname(dest));
      const stageAbs = safeJoin(stageDir, e.path_hash);
      fs.renameSync(stageAbs, dest);
      fsyncDir(path.dirname(dest));
      applied++;
      crash.at('between_renames');
    }

    // 4. APPLIED
    crash.at('before_applied');
    writeAtomicBytes(safeJoin(walDir, 'APPLIED'), '');
    fsyncDir(walDir);
    crash.at('after_applied');

    // 5. CLEANUP (asíncrono best-effort; no afecta corrección).
    try { fs.rmSync(walDir, { recursive: true, force: true }); } catch { /* ignorar */ }

    return { op_id, applied };
  } finally {
    for (const h of handles) h.release();
  }
}

/** Recupera cualquier WAL pendiente. Llamar al arrancar antes de aceptar requests. */
export function recoverPending(dataDirInput?: string): { recovered: number; discarded: number } {
  const dataDir = dataDirInput ?? getDataDir();
  const walRoot = safeJoin(dataDir, WAL);
  if (!fs.existsSync(walRoot)) return { recovered: 0, discarded: 0 };

  let recovered = 0, discarded = 0;
  for (const entry of fs.readdirSync(walRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const dir = safeJoin(walRoot, entry.name);
    const hasCommit = fs.existsSync(safeJoin(dir, 'COMMIT'));
    const hasApplied = fs.existsSync(safeJoin(dir, 'APPLIED'));
    const intentPath = safeJoin(dir, 'intent.json');

    if (!hasCommit) {
      // Nada del árbol vivo fue tocado (invariante §5.2). Barrer.
      fs.rmSync(dir, { recursive: true, force: true });
      discarded++;
      continue;
    }
    if (hasApplied) {
      fs.rmSync(dir, { recursive: true, force: true });
      continue;
    }

    // COMMIT sin APPLIED → reaplicar.
    const raw = readFileOrNull(intentPath);
    if (!raw) {
      // Estado anómalo: tenemos COMMIT pero no intent legible. No podemos
      // reaplicar sin contrato; dejamos el directorio para inspección humana.
      continue;
    }
    const intent = JSON.parse(raw) as Intent;
    for (const e of intent.entries) {
      const dest = safeJoin(dataDir, e.relPath);
      const current = readFileOrNull(dest);
      if (current !== null && sha256(current) === e.sha256_destino) continue;  // ya aplicado
      const stageAbs = safeJoin(dir, 'stage', e.path_hash);
      const staged = readFileOrNull(stageAbs);
      if (staged === null) {
        // Stage ausente. Dos casos:
        //  (a) rename ya ocurrió → el destino actual debe coincidir exactamente
        //      con sha256_destino. Si no coincide, hay CORRUPCIÓN.
        //  (b) stage nunca se escribió → sin forma de recuperar.
        // En ambos casos destructivos marcamos el WAL como corrupto y rehusamos
        // continuar: el servidor no debe aceptar escrituras hasta inspección humana.
        throw new WalCorruptionError(entry.name, e.relPath, current !== null ? sha256(current) : null, e.sha256_destino);
      }
      if (sha256(staged) !== e.sha256_destino) {
        throw new WalCorruptionError(entry.name, e.relPath, sha256(staged), e.sha256_destino);
      }
      ensureDir(path.dirname(dest));
      writeAtomicBytes(dest, staged);
    }
    writeAtomicBytes(safeJoin(dir, 'APPLIED'), '');
    fs.rmSync(dir, { recursive: true, force: true });
    recovered++;
  }
  return { recovered, discarded };
}

export class ConflictError extends Error {
  readonly code = 'VERSION_CONFLICT';
  readonly relPath: string;
  readonly expected: number | null;
  readonly actual: number | null;
  constructor(relPath: string, expected: number | null, actual: number | null) {
    super(`${relPath} esperaba v${expected} pero actual v${actual}`);
    this.relPath = relPath;
    this.expected = expected;
    this.actual = actual;
  }
}

export class WalCorruptionError extends Error {
  readonly code = 'WAL_CORRUPTION';
  readonly op_id: string;
  readonly relPath: string;
  readonly observedSha: string | null;
  readonly expectedSha: string;
  constructor(op_id: string, relPath: string, observed: string | null, expected: string) {
    super(`WAL corrupto en ${op_id} para ${relPath}: observado=${observed ?? 'ausente'} esperado=${expected}`);
    this.op_id = op_id;
    this.relPath = relPath;
    this.observedSha = observed;
    this.expectedSha = expected;
  }
}

/** Crash hook que lanza una excepción cuando se alcanza un punto específico. */
export function crashAt(point: CrashPoint): CrashHook {
  let fired = false;
  return {
    at(p) {
      if (!fired && p === point) {
        fired = true;
        throw new InjectedCrash(point);
      }
    },
  };
}

export class InjectedCrash extends Error {
  readonly code = 'INJECTED_CRASH';
  readonly point: CrashPoint;
  constructor(point: CrashPoint) {
    super(`crash inyectado en ${point}`);
    this.point = point;
  }
}
